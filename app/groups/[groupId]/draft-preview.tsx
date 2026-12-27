import { GroupIntro, ProductCards } from "@/components/group-view";
import { formatTaiwanDate, parseTaiwanDateTimeInput, type Product } from "@/lib/group-buy-domain";

interface DraftPreviewProps {
  fields: { name: string; description: string; deadline: string; pickupInfo: string; contactInfo: string };
  products: Product[];
}

function deadlineText(value: string): string {
  try {
    const date = parseTaiwanDateTimeInput(value);
    return formatTaiwanDate({ toDate: () => date, toMillis: () => date.getTime() });
  } catch {
    return "尚未設定";
  }
}

export function DraftPreview({ fields, products }: DraftPreviewProps) {
  return (
    <section aria-label="團購頁預覽" className="mb-6 overflow-hidden rounded-[1.25rem] border border-slate-300 bg-[var(--background)] pb-6">
      <p className="notice m-4">這是預覽，只有你看得到。發布後，團員打開連結會看到這個畫面。</p>
      <GroupIntro
        preview
        name={fields.name || "尚未填寫名稱"} description={fields.description || "尚未填寫說明"}
        pickupInfo={fields.pickupInfo || "尚未填寫"} contactInfo={fields.contactInfo || "尚未填寫"}
        deadlineText={deadlineText(fields.deadline)} status="open" statusLabel="開放登記"
      />
      <div className="page-width mt-6">
        <ProductCards products={products} disabled />
      </div>
    </section>
  );
}
