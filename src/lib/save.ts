import { isTauri, isAndroid } from "./platform";

/** Dosyayı İndirilenler klasörüne kaydeder ve kullanıcıya gösterilecek mesajı döndürür. */
export async function saveToDownloads(bytes: Uint8Array, filename: string, mimeType: string): Promise<string> {
  if (isTauri() && isAndroid()) {
    // Android 10+ kapsamlı depolama nedeniyle MediaStore üzerinden yazılır.
    const { AndroidFs, AndroidPublicGeneralPurposeDir, getAndroidApiLevel } = await import("tauri-plugin-android-fs-api");
    if ((await getAndroidApiLevel()) < 29 && !(await AndroidFs.checkPublicFilesPermission())) {
      if (!(await AndroidFs.requestPublicFilesPermission())) return "Depolama izni reddedildi";
    }
    let uri: Awaited<ReturnType<typeof AndroidFs.createNewPublicFile>> | undefined;
    try {
      uri = await AndroidFs.createNewPublicFile(AndroidPublicGeneralPurposeDir.Download, filename, mimeType, { isPending: true });
      await AndroidFs.writeFile(uri, bytes);
      await AndroidFs.setPublicFilePending(uri, false);
      await AndroidFs.scanPublicFile(uri);
    } catch {
      if (uri != null) await AndroidFs.removeFile(uri).catch(() => {});
      return `${filename} kaydedilemedi`;
    }
    return `${filename} İndirilenler klasörüne kaydedildi`;
  }

  if (isTauri()) {
    try {
      const { writeFile, BaseDirectory } = await import("@tauri-apps/plugin-fs");
      await writeFile(filename, bytes, { baseDir: BaseDirectory.Download });
      return `${filename} İndirilenler klasörüne kaydedildi`;
    } catch (err) {
      console.error("Tauri fs write failed:", err);
    }
  }

  const url = URL.createObjectURL(new Blob([bytes], { type: mimeType }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
  return `${filename} indirildi`;
}

const EXTENSIONS: Record<string, string> = {
  javascript: "js", js: "js", typescript: "ts", ts: "ts", tsx: "tsx", jsx: "jsx", python: "py", py: "py",
  java: "java", kotlin: "kt", c: "c", cpp: "cpp", "c++": "cpp", csharp: "cs", "c#": "cs", go: "go", rust: "rs",
  html: "html", xml: "xml", css: "css", json: "json", yaml: "yml", yml: "yml", markdown: "md", md: "md",
  bash: "sh", sh: "sh", shell: "sh", sql: "sql", php: "php", ruby: "rb", swift: "swift", dart: "dart", lua: "lua",
};

export function saveCode(code: string, language: string): Promise<string> {
  const ext = EXTENSIONS[language.toLowerCase()] ?? "txt";
  const stamp = new Date().toISOString().replace(/\D/g, "").slice(0, 14);
  return saveToDownloads(new TextEncoder().encode(code), `kod-${stamp}.${ext}`, "text/plain");
}
