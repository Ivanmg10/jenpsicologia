/** Hands bytes to the browser as a download; works on Android Chrome and macOS or iOS Safari. */
export function saveFile(bytes: Uint8Array<ArrayBuffer>, name: string, type: string): void {
  const url = URL.createObjectURL(new Blob([bytes], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.rel = 'noopener';
  document.body.append(link);
  link.click();
  link.remove();
  // Safari and Android Chrome read the blob after click() returns: revoking at once cancels the download.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
