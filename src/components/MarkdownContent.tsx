import clsx from "clsx";
import ReactMarkdown from "react-markdown";

type MarkdownContentProps = {
  children: string;
  className?: string;
};

/** Affiche un texte Markdown en HTML, avec le style de base de `@tailwindcss/typography`. */
export default function MarkdownContent({
  children,
  className,
}: MarkdownContentProps) {
  return (
    <div className={clsx("prose max-w-none dark:prose-invert", className)}>
      <ReactMarkdown>{children}</ReactMarkdown>
    </div>
  );
}
