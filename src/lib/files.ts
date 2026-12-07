// Her dosya türünü modelin okuyabileceği bir biçime çevirir.

const NATIVE = /^(image\/(png|jpeg|webp|heic|heif)|audio\/(wav|x-wav|mp3|mpeg|aiff|aac|ogg|flac|mp4)|video\/(mp4|mpeg|mov|quicktime|avi|x-flv|mpg|webm|wmv|3gpp)|application\/pdf)$/;
const MAX_TEXT = 200_000;

const asText = (name: string, body: string) =>
  new File([body], name, { type: "text/plain" });

async function bytesOf(blob: Blob): Promise<Uint8Array> {
  return new Uint8Array(await blob.arrayBuffer());
}

/** UTF-8 metin ise içeriği, ikili dosya ise null döndürür. */
function decodeText(bytes: Uint8Array): string | null {
  if (bytes.includes(0)) return null;
  const text = new TextDecoder("utf-8").decode(bytes);
  const bad = text.split("�").length - 1;
  return bad > text.length / 100 ? null : text;
}

/** ZIP tabanlı dosyaların (apk, jar, zip, docx, xlsx...) içindekileri ve metin parçalarını çıkarır. */
async function describeZip(file: File): Promise<string | null> {
  const tail = await bytesOf(file.slice(Math.max(0, file.size - 65_557)));
  const tv = new DataView(tail.buffer);
  let eocd = tail.length - 22;
  while (eocd >= 0 && tv.getUint32(eocd, true) !== 0x06054b50) eocd--;
  if (eocd < 0) return null;
  const size = tv.getUint32(eocd + 12, true);
  const offset = tv.getUint32(eocd + 16, true);
  const dir = await bytesOf(file.slice(offset, offset + size));
  const dv = new DataView(dir.buffer);

  const names: string[] = [];
  const texts: string[] = [];
  let textTotal = 0;
  for (let p = 0; p + 46 <= dir.length && dv.getUint32(p, true) === 0x02014b50; ) {
    const method = dv.getUint16(p + 10, true);
    const packed = dv.getUint32(p + 20, true);
    const full = dv.getUint32(p + 24, true);
    const nameLen = dv.getUint16(p + 28, true);
    const local = dv.getUint32(p + 42, true);
    const name = new TextDecoder().decode(dir.subarray(p + 46, p + 46 + nameLen));
    p += 46 + nameLen + dv.getUint16(p + 30, true) + dv.getUint16(p + 32, true);
    names.push(`${name} (${full} bayt)`);

    const readable = /\.(txt|md|json|xml|html|css|js|ts|java|kt|py|c|cpp|h|properties|gradle|yml|yaml|toml|csv|pro|sh|mf)$/i.test(name);
    if (!readable || full > 40_000 || textTotal > MAX_TEXT / 2 || (method !== 0 && method !== 8)) continue;
    try {
      const head = new DataView(await file.slice(local, local + 30).arrayBuffer());
      const start = local + 30 + head.getUint16(26, true) + head.getUint16(28, true);
      let data: Blob = file.slice(start, start + packed);
      if (method === 8) {
        data = await new Response(data.stream().pipeThrough(new DecompressionStream("deflate-raw"))).blob();
      }
      const text = decodeText(await bytesOf(data)); // APK içindeki ikili XML burada elenir
      if (text) {
        texts.push(`--- ${name} ---\n${text}`);
        textTotal += text.length;
      }
    } catch { /* bu girdi okunamadı */ }
  }
  return `Arşiv içindeki ${names.length} dosya:\n${names.slice(0, 3000).join("\n")}\n\n${texts.join("\n\n")}`.slice(0, MAX_TEXT);
}

/** Yüklemeden önce dosyayı desteklenen bir biçime getirir. */
export async function prepareFile(file: File): Promise<{ file: File; mimeType: string }> {
  const type = file.type || "";
  if (NATIVE.test(type)) return { file, mimeType: type };

  if (type.startsWith("image/") && type !== "image/svg+xml") {
    try {
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement("canvas");
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      canvas.getContext("2d")!.drawImage(bitmap, 0, 0);
      const png = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
      if (png) return { file: new File([png], file.name, { type: "image/png" }), mimeType: "image/png" };
    } catch { /* ikili dosya olarak devam et */ }
  }

  const header = await bytesOf(file.slice(0, 4));
  const info = `Dosya adı: ${file.name}\nTür: ${type || "bilinmiyor"}\nBoyut: ${file.size} bayt\n\n`;

  if (header[0] === 0x50 && header[1] === 0x4b) {
    const listing = await describeZip(file);
    if (listing) return { file: asText(file.name, info + listing), mimeType: "text/plain" };
  }

  const start = await bytesOf(file.slice(0, MAX_TEXT));
  // Sonda yarım kalan çok baytlı karakter metni ikili saydırmasın.
  const text = decodeText(file.size > MAX_TEXT ? start.subarray(0, start.length - 4) : start);
  if (text !== null) return { file: asText(file.name, info + text), mimeType: "text/plain" };

  const strings = new TextDecoder("latin1").decode(start).match(/[\x20-\x7e]{5,}/g) ?? [];
  return {
    file: asText(file.name, `${info}İkili dosya. İçindeki okunabilir metinler:\n${strings.join("\n")}`.slice(0, MAX_TEXT)),
    mimeType: "text/plain",
  };
}
