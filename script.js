document.addEventListener('DOMContentLoaded', () => {
    const fileInput = document.getElementById('file-input');
    const metadataOutput = document.getElementById('metadata-output');
    const fileNameDisplay = document.getElementById('file-name');
    const coverArt = document.getElementById('cover-art');
    const defaultCoverArt = 'placeholder.png';

    fileInput.addEventListener('change', handleFileSelect);

    function handleFileSelect(event) {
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

        window.jsmediatags.read(file, {
            onSuccess: function(tag) {
                displayMetadata(basicInfo, tag.tags);
                displayCoverArt(tag.tags.picture);
            },
            onError: function(error) {
                console.error(error);
                let errorMessage = `Could not read metadata. Error: ${error.type}`;
                if(error.info) {
                    errorMessage += ` - ${error.info}`;
                }
                displayMetadata(basicInfo, { error: errorMessage });
                coverArt.src = defaultCoverArt;
            }
        });
    }

    function displayMetadata(basicInfo, tags) {
        const allInfo = {
            "File Info": basicInfo,
            "Tags": tags || "No tags found."
        };

        metadataOutput.textContent = JSON.stringify(allInfo, null, 2);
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

