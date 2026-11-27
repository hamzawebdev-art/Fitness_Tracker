import api from '../api/client';

// Downloads a file from the API (the token is sent in the header, so we fetch it as a blob)
export async function downloadFile(path, params, fallbackName) {
  try {
    const res = await api.get(path, { params, responseType: 'blob' });
    const m = /filename="?([^";]+)"?/.exec(res.headers['content-disposition'] || '');
    const url = URL.createObjectURL(res.data);
    const a = document.createElement('a');
    a.href = url; a.download = m ? m[1] : fallbackName;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  } catch (err) {
    // error bodies also arrive as blobs - read the JSON message out of them
    let msg = err.message;
    const d = err.response?.data;
    if (d instanceof Blob) { try { msg = JSON.parse(await d.text()).message || msg; } catch { /* keep default */ } }
    throw new Error(msg || 'Download failed');
  }
}
