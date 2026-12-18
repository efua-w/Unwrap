import Image from "next/image";

type Props = {
  /** Height in px. Width scales proportionally (780:304 ≈ 2.56:1). */
  height?: number;
  className?: string;
};

export function Wordmark({ height = 24, className }: Props) {
  const width = Math.round((780 / 304) * height);
  return (
    <Image
      src="/unwrap-wordmark.svg"
      alt="Unwrap"
      width={width}
      height={height}
      className={className}
      priority
    />
  );
}
