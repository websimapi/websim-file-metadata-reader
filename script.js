document.addEventListener('DOMContentLoaded', () => {
    const fileInput = document.getElementById('file-input');
    const metadataOutput = document.getElementById('metadata-output');
    const fileNameDisplay = document.getElementById('file-name');
    const coverArt = document.getElementById('cover-art');
    const defaultCoverArt = 'placeholder.png';

    fileInput.addEventListener('change', handleFileSelect);

    async function handleFileSelect(event) {
        const file = event.target.files[0];
        if (!file) {
            return;
        }

        fileNameDisplay.textContent = file.name;
        metadataOutput.textContent = 'Reading metadata...';
        coverArt.src = defaultCoverArt;

        const basicInfo = {
            fileName: file.name,
            fileSize: `${(file.size / 1024 / 1024).toFixed(2)} MB`,
            fileType: file.type || 'N/A',
            lastModified: new Date(file.lastModified).toLocaleString(),
        };

        const tagsPromise = new Promise((resolve) => {
            // Add a guard to ensure the library is loaded.
            if (!window.jsmediatags) {
                console.error("jsmediatags library not found.");
                resolve({ error: "jsmediatags library not loaded." });
                return;
            }

            window.jsmediatags.read(file, {
                onSuccess: (tag) => {
                    // It's possible for a file to have no tags, so we need to check.
                    if (tag && tag.tags) {
                        displayCoverArt(tag.tags.picture);
                        resolve(tag.tags);
                    } else {
                        // Resolve with a clear message if no tags are found.
                        resolve({ info: "No standard tags found in file." });
                    }
                },
                onError: (error) => {
                    console.error(error);
                    let errorMessage = `Could not read standard tags. Error: ${error.type}`;
                    if(error.info) {
                        errorMessage += ` - ${error.info}`;
                    }
                    resolve({ error: errorMessage });
                }
            });
        });

        const c2paPromise = readC2PAMetadata(file);

        const [tags, c2paData] = await Promise.all([tagsPromise, c2paPromise]);

        displayMetadata(basicInfo, tags, c2paData);
    }

    function readC2PAMetadata(file) {
        return new Promise((resolve) => {
            // C2PA UUID: be7acfcb-97a9-42e8-9c71-999491e3afac
            const C2PA_UUID = [0xbe, 0x7a, 0xcf, 0xcb, 0x97, 0xa9, 0x42, 0xe8, 0x9c, 0x71, 0x99, 0x94, 0x91, 0xe3, 0xaf, 0xac];
            let foundC2PA = false;
            let isPromiseSettled = false;

            // Corrected check for library availability.
            // cbor-x exposes a global 'CBOR', not 'cbor'.
            if (typeof MP4Box === 'undefined') {
                resolve({ c2pa_error: "MP4Box library not loaded." });
                return;
            }
            if (typeof CBOR === 'undefined') {
                resolve({ c2pa_error: "CBOR library not loaded." });
                return;
            }

            const reader = new FileReader();
            reader.onload = function(e) {
                const arrayBuffer = e.target.result;
                const mp4boxfile = MP4Box.createFile();

                mp4boxfile.onBox = function(box) {
                    if (isPromiseSettled) return;
                    if (box.type === 'uuid') {
                        const usertype = box.usertype;
                        let match = usertype && usertype.length === 16;
                        for (let i = 0; match && i < 16; i++) {
                            if (usertype[i] !== C2PA_UUID[i]) {
                                match = false;
                            }
                        }

                        if (match) {
                            foundC2PA = true;
                            try {
                                const decoded = CBOR.decode(box.data); // Corrected to use CBOR
                                resolve({ c2pa: decoded });
                            } catch (err) {
                                resolve({ c2pa_error: "Found C2PA box, but failed to decode CBOR payload.", details: err.message });
                            }
                            isPromiseSettled = true;
                            mp4boxfile.stop();
                        }
                    }
                };

                mp4boxfile.onReady = function(info) { 
                    // This is called when the 'moov' box is parsed.
                    // We need to wait for the whole file to be parsed in case the 'uuid' is at the end.
                };

                mp4boxfile.onError = function(e) {
                    if (isPromiseSettled) return;
                    // Don't reject, just resolve with error info
                    resolve({ c2pa_error: "Error parsing MP4 file.", details: e });
                    isPromiseSettled = true;
                };

                const buffer = arrayBuffer;
                buffer.fileStart = 0;
                mp4boxfile.appendBuffer(buffer);
                mp4boxfile.flush();
                
                // After flush() is called, all synchronous box parsing is done.
                // If the box was found, the promise is already resolved. If not, resolve now.
                if (!isPromiseSettled && !foundC2PA) {
                    resolve({ c2pa: "No C2PA metadata box found." });
                    isPromiseSettled = true;
                }
            };
            
            reader.onerror = function(e) {
                if (isPromiseSettled) return;
                resolve({ c2pa_error: "Could not read file.", details: e });
                isPromiseSettled = true;
            };

            reader.readAsArrayBuffer(file);
        });
    }

    function displayMetadata(basicInfo, tags, c2paData) {
        const allInfo = {
            "File Info": basicInfo,
            "Standard Tags": tags || "No tags found.",
            "C2PA Provenance": c2paData || "C2PA check not run."
        };

        metadataOutput.textContent = JSON.stringify(allInfo, (key, value) => {
             if (value instanceof Uint8Array) {
                return `Uint8Array(length:${value.length})`;
            }
            if (typeof value === 'bigint') {
                return value.toString();
            }
            return value;
        }, 2);
    }

    function displayCoverArt(picture) {
        if (picture) {
            let base64String = "";
            for (let i = 0; i < picture.data.length; i++) {
                base64String += String.fromCharCode(picture.data[i]);
            }
            const base64 = `data:${picture.format};base64,${window.btoa(base64String)}`;
            coverArt.src = base64;
        } else {
            coverArt.src = defaultCoverArt;
        }
    }
});