const iconMap = {
  "house.fill": "home",
  "cart.fill": "shopping_cart",
  "doc.plaintext": "description",
  "cube.box": "inventory_2",
  "exclamationmark.circle": "warning",
  "receipt": "receipt_long",
  "gearshape": "settings",
  "person.crop.circle": "account_circle",
  "creditcard": "credit_card",
  "arrow.down.to.line": "download",
  "paperplane": "send",
  "chart.bar": "bar_chart",
  "chevron.left": "chevron_left",
  "chevron.right": "chevron_right",
  "shield.fill": "shield",
  "printer": "print",
  "search": "search",
  "add": "add",
  "person.circle": "account_circle"
};

export default function Icon({ name, size = 18, className = "" }) {
  const icon = iconMap[name] || name;
  return (
    <span
      className={`material-symbols-outlined ${className}`}
      style={{ fontSize: size, lineHeight: 1 }}
      aria-hidden="true"
    >
      {icon}
    </span>
  );
}
