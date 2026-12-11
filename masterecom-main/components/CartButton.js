"use client";
import { useStore } from "./Store";
import Icon from "./Icon";
export default function CartButton() {
  const { count, setOpen } = useStore();
  return <button className="icon-btn cart-btn" aria-label="Open bag" onClick={() => setOpen(true)}><Icon name="bag" size={16} />{count > 0 && <span className="badge">{count}</span>}</button>;
}
