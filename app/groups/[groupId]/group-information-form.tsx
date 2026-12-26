import type { FormEvent } from "react";

interface GroupInformationFormProps {
  isDraft: boolean;
  busy: boolean;
  fields: { name: string; description: string; deadline: string; pickupInfo: string; contactInfo: string };
  setName: (value: string) => void;
  setDescription: (value: string) => void;
  setDeadline: (value: string) => void;
  setPickupInfo: (value: string) => void;
  setContactInfo: (value: string) => void;
  saveGroup: (event: FormEvent<HTMLFormElement>) => Promise<void>;
  publish: () => Promise<void>;
}

export function GroupInformationForm({
  isDraft, busy, fields, setName, setDescription, setDeadline, setPickupInfo, setContactInfo, saveGroup, publish,
}: GroupInformationFormProps) {
  const { name, description, deadline, pickupInfo, contactInfo } = fields;
  return (
    <form className="panel space-y-4" onSubmit={saveGroup}>
      <div>
        <h2 className="text-xl font-bold">團購資訊</h2>
        <p className="mt-1 text-sm text-slate-600">
          {isDraft ? "先儲存草稿，檢查商品後再發布。" : "發布後只可調整說明、聯絡與取貨資訊。"}
        </p>
      </div>
      <div>
        <label htmlFor="group-name">團購名稱 *</label>
        <input id="group-name" maxLength={100} required disabled={!isDraft} value={name} onChange={(event) => setName(event.target.value)} />
      </div>
      <div>
        <label htmlFor="group-description">團購說明 *</label>
        <textarea id="group-description" maxLength={2000} required rows={3} value={description} onChange={(event) => setDescription(event.target.value)} />
      </div>
      <div className="sm:max-w-xs">
        <label htmlFor="group-deadline">截止時間（台灣時間）*</label>
        <input id="group-deadline" type="datetime-local" required disabled={!isDraft} value={deadline} onChange={(event) => setDeadline(event.target.value)} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="pickup-info">取貨方式 *</label>
          <textarea id="pickup-info" maxLength={1000} required rows={2} value={pickupInfo} onChange={(event) => setPickupInfo(event.target.value)} />
        </div>
        <div>
          <label htmlFor="contact-info">團長聯絡資訊 *</label>
          <textarea id="contact-info" maxLength={500} required rows={2} value={contactInfo} onChange={(event) => setContactInfo(event.target.value)} />
        </div>
      </div>
      <div className="flex flex-wrap gap-3">
        <button type="submit" className="button-secondary" disabled={busy}>儲存資料</button>
        {isDraft && (
          <button type="button" className="button-primary" disabled={busy} onClick={() => void publish()}>
            發布團購
          </button>
        )}
      </div>
    </form>
  );
}
