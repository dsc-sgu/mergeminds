import { useState } from "react";
import { createRoot } from "react-dom/client";
import { Button, MantineProvider } from "@mantine/core";
import "@mantine/core/styles.css";
import { MarkdownEditor } from "../../../src/modules/markdown/public.ui.ts";
import { EmojiPicker } from "../../../src/modules/emoji-picker/public.ui.ts";

const icons = ["🌙", "☀️"] as const;

function Fixture() {
  const [value, onChange] = useState("ab");
  const [icon, setIcon] = useState<(typeof icons)[number]>("🌙");
  const plain = location.search === "?plain";

  if (plain) {
    return <MarkdownEditor label="Текст" value={value} onChange={onChange} />;
  }

  return (
    <>
      <EmojiPicker label="Значок" emojis={icons} value={icon} onSelect={setIcon} />
      <MarkdownEditor
        label="Комментарий"
        required
        maxLength={10}
        error={value === "!" ? "Ошибка" : undefined}
        value={value}
        onChange={onChange}
        renderToolbarActions={({ insertText }) => (
          <>
            <Button onClick={() => insertText("**")}>Вставить звёздочки</Button>
            <EmojiPicker
              label="Вставить символ"
              emojis={[...icons, "📚", "💻", "🧪", "🧮", "🎓", "📝", "💡"]}
              onSelect={insertText}
            />
          </>
        )}
      />
    </>
  );
}

createRoot(document.getElementById("root")!).render(
  <MantineProvider>
    <Fixture />
  </MantineProvider>,
);
