// Yarıda kalan yanıtı kaldığı yerden sürdürmek için yardımcılar.

export const CONTINUE_PROMPT =
  "Your previous reply was cut off. Continue exactly from the last character. " +
  "Do not repeat anything, do not add an introduction or apology, and do not open a new code fence.";

/**
 * Devam yanıtı yine de yeni bir ``` ile başlarsa ve önceki metinde kod bloğu açıksa
 * o satırı atar. İlk satır tamamlanana kadar metni bekletir.
 */
export function continuationFilter(previous: string, emit: (text: string) => void) {
  const inFence = (previous.match(/^\s*```/gm)?.length ?? 0) % 2 === 1;
  let head: string | null = inFence ? "" : null;
  const release = () => {
    if (head === null) return;
    const text = head.replace(/^\s*```[\w+-]*[ \t]*\n/, "");
    head = null;
    if (text) emit(text);
  };
  return {
    push(text: string) {
      if (head === null) return emit(text);
      head += text;
      if (head.trimStart().includes("\n")) release();
    },
    flush: release,
  };
}
