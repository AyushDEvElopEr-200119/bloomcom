"use client";
import { z } from "zod";
import { useForm, Input, Select } from "./ui";

/* All 28 states and 8 union territories, so customers anywhere in India can order */
export const STATES = [
  "Andaman and Nicobar Islands", "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chandigarh", "Chhattisgarh",
  "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jammu and Kashmir",
  "Jharkhand", "Karnataka", "Kerala", "Ladakh", "Lakshadweep", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya",
  "Mizoram", "Nagaland", "Odisha", "Puducherry", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", "Tripura",
  "Uttar Pradesh", "Uttarakhand", "West Bengal",
];
export const addressSchema = z.object({
  label: z.string().min(1),
  name: z.string().trim().min(2, "Enter the recipient's full name."),
  phone: z.string().regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit mobile number."),
  line: z.string().trim().min(6, "Enter house number, street and area."),
  city: z.string().trim().min(2, "Enter the city."),
  state: z.string().min(1, "Choose a state."),
  pin: z.string().regex(/^\d{6}$/, "Enter a 6-digit PIN code."),
  def: z.boolean().optional(),
});
export const blankAddress = { label: "Home", name: "", phone: "", line: "", city: "", state: "", pin: "", def: false };
export const fmtAddress = a => `${a.line}, ${a.city}, ${a.state} ${a.pin}`;

/* Shared add/edit address form (checkout and My addresses). */
export default function AddressForm({ initial = blankAddress, onSave, onCancel, saveLabel = "Save address", formId }) {
  const { errors, bind, submit, values, set } = useForm(addressSchema, { ...blankAddress, ...initial });
  return (
    <form id={formId} className="form" noValidate onSubmit={submit(d => onSave({ ...initial, ...d }))}>
      <div className="sizes" role="radiogroup" aria-label="Address type">{["Home", "Work", "Other"].map(l => <button type="button" key={l} className={values.label === l ? "on" : ""} onClick={() => set("label", l)}>{l}</button>)}</div>
      <div className="row2">
        <Input label="Full name" autoComplete="name" error={errors.name} {...bind("name")} />
        <Input label="Mobile number" inputMode="numeric" autoComplete="tel-national" error={errors.phone} {...bind("phone", v => v.replace(/\D/g, "").slice(0, 10))} />
      </div>
      <Input label="House no., street, area" autoComplete="street-address" error={errors.line} {...bind("line")} />
      <div className="row2">
        <Input label="City" autoComplete="address-level2" error={errors.city} {...bind("city")} />
        <Select label="State" placeholder="Choose a state" options={STATES} error={errors.state} {...bind("state")} />
      </div>
      <div className="row2">
        <Input label="PIN code" inputMode="numeric" autoComplete="postal-code" error={errors.pin} {...bind("pin", v => v.replace(/\D/g, "").slice(0, 6))} />
        <label className="fld-check" style={{ alignSelf: "end", paddingBottom: 14 }}><input type="checkbox" {...bind("def")} /><span>Make this my default address</span></label>
      </div>
      {!formId && <div className="btn-row">{onCancel && <button type="button" className="btn btn-outline" onClick={onCancel}>Cancel</button>}<button className="btn btn-dark">{saveLabel}</button></div>}
    </form>
  );
}
