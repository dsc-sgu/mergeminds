import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

import "./markdown.css";

export type MarkdownProps = { source: string };

export function Markdown({ source }: MarkdownProps) {
  return (
    <div className="mm-markdown">
      <ReactMarkdown remarkPlugins={[remarkGfm]} skipHtml disallowedElements={["img"]}>
        {source}
      </ReactMarkdown>
    </div>
  );
}
