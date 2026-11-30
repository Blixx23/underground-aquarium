/**
 * A listing photo in a card, shown whole. Sellers often post tall flyer-style
 * images with the name and price written on them, and cropping cut that off.
 * The same image, blurred and dimmed, fills the space around it, so the card
 * still looks full. Both use one URL, so it downloads once.
 */
export default function CardPhoto({
  src,
  alt,
  className = "",
}: {
  src: string;
  alt: string;
  /** Extra classes for the sharp, whole photo (hover effects and such). */
  className?: string;
}) {
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt=""
        aria-hidden
        loading="lazy"
        className="absolute inset-0 h-full w-full scale-110 object-cover opacity-40 blur-xl"
      />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={alt} loading="lazy" className={`relative h-full w-full object-contain ${className}`} />
    </>
  );
}
