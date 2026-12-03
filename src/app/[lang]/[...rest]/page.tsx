import { notFound } from "next/navigation";

/** Tanımsız tüm yollar dile uygun 404 ekranını gösterir. */
export default function CatchAll() {
  notFound();
}
