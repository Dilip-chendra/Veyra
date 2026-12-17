import Image from "next/image";

interface MarketingHeroVisualProps {
  src: string;
  alt: string;
  width: number;
  height: number;
  className?: string;
}

export function MarketingHeroVisual({ src, alt, width, height, className = "" }: MarketingHeroVisualProps) {
  return (
    <div className={`relative w-full animate-fadeUp motion-reduce:animate-none ${className}`}>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-4 rounded-[2rem] bg-emerald-500/[0.08] blur-2xl"
      />
      <figure className="relative overflow-hidden rounded-2xl sm:rounded-3xl border border-white/[0.12] bg-[#0a0f18] shadow-2xl shadow-black/75">
        <Image
          src={src}
          alt={alt}
          width={width}
          height={height}
          priority
          sizes="(max-width: 1023px) 100vw, 45vw"
          className="block h-auto w-full"
        />
      </figure>
    </div>
  );
}
