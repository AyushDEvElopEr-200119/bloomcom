/*
  Store identity. Everything a business that buys Bloom would rebrand lives here.
  The onboarding wizard (later phase) will write these values into the data layer.
*/
export const brand = {
  name: "Bloom",
  tagline: "Shop in bloom",
  company: "Subupee Infotech",
  email: "support@bloom.store",
  phone: "+91 80 4000 2026",
  address: "Bloom Commerce, 4th Floor, Indiranagar, Bengaluru 560038",
  hours: "Mon–Sat, 9 am – 8 pm IST",
  orderPrefix: "BL",
  colors: { brand1: "#E5487A", brand2: "#F7A23B", mid: "#EE6F55", ink: "#141413" },
  socials: [["Instagram", "https://instagram.com"], ["Facebook", "https://facebook.com"], ["X", "https://x.com"], ["YouTube", "https://youtube.com"]],
  freeShipOver: 499,
};
export const title = x => (x ? `${x} | ${brand.name}` : brand.name);
