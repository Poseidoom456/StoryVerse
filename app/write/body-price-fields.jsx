export default function BodyPriceFields({ content }) {
  return <>
    <label>Агуулга<textarea name="body" required maxLength={80000} rows={12} defaultValue={content?.body} /></label>
    <label>Унших үнэ (₮)<input name="price" type="number" min={0} max={1000000} step={1} required defaultValue={content?.price ?? 0} /><small>Үнэгүй уншуулах бол 0 гэж оруулна.</small></label>
  </>;
}
