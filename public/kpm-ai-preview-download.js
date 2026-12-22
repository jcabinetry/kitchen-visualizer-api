/* Label only exported copies; never modify the generated preview or source photo. */
(function () {
  "use strict";
  const notice = "AI-generated design preview. Actual colors, materials and finished results may vary.";
  window.kpmLabelPreviewDownload = function (image, originalUrl, filename) {
    let url = originalUrl;
    try {
      if (!image || !image.naturalWidth || !image.naturalHeight || image.src !== originalUrl) return url;
      const canvas = document.createElement("canvas");
      const width = image.naturalWidth, height = image.naturalHeight;
      const ctx = canvas.getContext("2d");
      if (!ctx) return url;
      const fontSize = Math.max(12, Math.round(width * 0.017));
      const padding = Math.max(8, Math.round(width * 0.018));
      const lineHeight = Math.ceil(fontSize * 1.45);
      const font = fontSize + "px Arial, sans-serif";
      ctx.font = font;
      const lines = [];
      let line = "";
      for (const word of notice.split(" ")) {
        const next = line ? line + " " + word : word;
        if (line && ctx.measureText(next).width > width - padding * 2) { lines.push(line); line = word; }
        else line = next;
      }
      if (line) lines.push(line);
      canvas.width = width;
      canvas.height = height + padding * 2 + lineHeight * lines.length;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image, 0, 0, width, height);
      ctx.fillStyle = "#334155";
      ctx.font = font;
      ctx.textBaseline = "top";
      lines.forEach((text, index) => ctx.fillText(text, padding, height + padding + index * lineHeight));
      const mime = /\.jpe?g$/i.test(filename) ? "image/jpeg" : "image/png";
      const encoded = canvas.toDataURL(mime, 0.95);
      if (encoded.startsWith("data:image/")) url = encoded;
    } catch (error) {
      // A cross-origin image without canvas permission must remain downloadable.
      console.warn("Could not add the AI preview notice to the image copy.", error);
    }
    return url;
  };
})();
