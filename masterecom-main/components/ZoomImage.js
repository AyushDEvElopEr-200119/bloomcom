"use client";
import { useState, forwardRef } from "react";
/* Zooms into the image where the cursor is */
const ZoomImage = forwardRef(function ZoomImage({ src, alt = "", style, className = "" }, ref) {
  const [z, setZ] = useState(null);
  return (
    <div className={`zoom ${className}`} onMouseMove={e => { const r = e.currentTarget.getBoundingClientRect(); setZ({ x: (e.clientX - r.left) / r.width * 100, y: (e.clientY - r.top) / r.height * 100 }); }} onMouseLeave={() => setZ(null)}>
      <img ref={ref} src={src} alt={alt} style={{ ...style, transformOrigin: z ? `${z.x}% ${z.y}%` : "center", transform: z ? "scale(2)" : "scale(1)" }} />
    </div>
  );
});
export default ZoomImage;
