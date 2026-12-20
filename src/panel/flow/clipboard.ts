// Clipboard helpers that work in CEP's Chromium runtime as well as in a browser.

export async function writeClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall through to the legacy path */
  }
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

export async function readClipboard(): Promise<string | null> {
  try {
    if (navigator.clipboard && navigator.clipboard.readText) {
      return await navigator.clipboard.readText();
    }
  } catch {
    /* permission denied */
  }
  return null;
}

export function downloadText(filename: string, text: string, mime = "application/json"): boolean {
  try {
    const blob = new Blob([text], { type: mime });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    anchor.style.display = "none";
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    return true;
  } catch {
    return false;
  }
}

/**
 * Save text using the CEP file-system bridge when available, otherwise fall
 * back to the browser download flow. CEP panels cannot rely on <a download>
 * opening a usable save dialog, so native save is the primary path in AE.
 */
export function saveTextFile(filename: string, text: string, mime = "application/json"): boolean {
  const cep = (window as any).cep;
  try {
    if (cep && cep.fs) {
      let selected: any = null;
      if (typeof cep.fs.showSaveDialogEx === "function") {
        selected = cep.fs.showSaveDialogEx("Export RayneTools Flow presets", "", ["json"], filename);
      } else if (typeof cep.fs.showSaveDialog === "function") {
        selected = cep.fs.showSaveDialog("Export RayneTools Flow presets", "", ["json"]);
      }
      if (selected) {
        if (selected.err !== 0 || !selected.data) return false;
        let path = String(selected.data);
        if (!/\.json$/i.test(path)) path += ".json";
        const encoding =
          cep.encoding && cep.encoding.UTF8 ? cep.encoding.UTF8 : "UTF-8";
        const write = cep.fs.writeFile(path, text, encoding);
        return !!write && write.err === 0;
      }
    }
  } catch {
    /* fall through to the browser download */
  }
  return downloadText(filename, text, mime);
}

/** True when the CEP host exposes its file-system bridge. */
export function hasCepFileSystem(): boolean {
  const cep = (window as any).cep;
  return !!(
    cep &&
    cep.fs &&
    (typeof cep.fs.showSaveDialogEx === "function" || typeof cep.fs.showSaveDialog === "function")
  );
}

/** Open a text file through CEP when available. */
export async function openTextFile(extensions: string[] = ["json"]): Promise<{ name: string; text: string } | null> {
  const cep = (window as any).cep;
  try {
    if (cep && cep.fs) {
      let dialog: any = null;
      if (typeof cep.fs.showOpenDialogEx === "function") {
        dialog = cep.fs.showOpenDialogEx(
          false,
          false,
          "Import RayneTools Flow presets",
          "",
          extensions
        );
      } else if (typeof cep.fs.showOpenDialog === "function") {
        dialog = cep.fs.showOpenDialog(
          false,
          false,
          "Import RayneTools Flow presets",
          "",
          extensions
        );
      }
      if (dialog) {
        if (dialog.err !== 0 || !dialog.data) return null;
        const paths = Array.isArray(dialog.data) ? dialog.data : [dialog.data];
        const path = String(paths[0] || "");
        if (!path) return null;
        const encoding = cep.encoding && cep.encoding.UTF8 ? cep.encoding.UTF8 : "UTF-8";
        const read = cep.fs.readFile(path, encoding);
        if (!read || read.err !== 0 || read.data == null) return null;
        const name = path.split(/[\\/]/).pop() || "library.json";
        return { name, text: String(read.data) };
      }
    }
  } catch {
    /* fall through */
  }
  return null;
}
