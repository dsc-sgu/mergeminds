import { EmojiPicker } from "../../../src/modules/emoji-picker/public.ui.ts";

const emojis = ["🌙", "☀️"] as const;

// Проверяет вывод типа из набора, даже когда обработчик принимает любую строку.
<EmojiPicker
  emojis={emojis}
  // @ts-expect-error Выбранное значение должно входить в набор.
  value="🎨"
  label="Значок"
  onSelect={(_emoji: string) => {}}
/>;
