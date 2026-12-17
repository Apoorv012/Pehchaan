import type { BusinessProfile } from "@/lib/profile/schema";

/** Demo business. Dummy data: the people, numbers and address are made up. */
export const seedProfile: BusinessProfile = {
  name: "Meera Sweets",
  ownerName: "Rakesh Khandelwal",
  showOwnerName: true,
  categoryKey: "sweets_bakery",
  category: "sweet shop",
  tagline: "Pure desi ghee mithai since 1987",
  story:
    "Started by Meera Devi in a small corner of Johari Bazaar in 1987. Her son Rakesh runs it now, and the kaju katli is still made by hand every morning from her recipe.",
  since: 1987,
  offerings: [
    { id: "o1", name: "Kaju Katli", price: "₹1,100/kg", note: "made fresh every morning", featured: true },
    { id: "o2", name: "Ghevar", price: "₹650/kg", note: "Teej and Raksha Bandhan special" },
    { id: "o3", name: "Motichoor Ladoo", price: "₹520/kg" },
    { id: "o4", name: "Rasmalai", price: "₹40/piece" },
    { id: "o5", name: "Mawa Kachori", price: "₹35/piece", note: "Jaipur's own" },
    { id: "o6", name: "Wedding & festival gift boxes", price: "from ₹450", note: "custom packing, bulk orders" },
  ],
  hours: {
    mon: { open: "08:00", close: "22:00", closed: false },
    tue: { open: "08:00", close: "22:00", closed: false },
    wed: { open: "08:00", close: "22:00", closed: false },
    thu: { open: "08:00", close: "22:00", closed: false },
    fri: { open: "08:00", close: "22:00", closed: false },
    sat: { open: "08:00", close: "22:30", closed: false },
    sun: { open: "09:00", close: "14:00", closed: false },
  },
  address: "Shop 14, Johari Bazaar, Jaipur, Rajasthan 302003",
  landmark: "Opposite Hawa Mahal bus stop",
  city: "Jaipur",
  phone: "+91 98290 00000",
  whatsapp: "+91 98290 00000",
  customers:
    "Local families buying for daily puja and guests, plus wedding families ordering gift boxes in bulk, and tourists who come for ghevar.",
  differentiator: "Only pure desi ghee, no colours, and recipes unchanged since 1987.",
  services: ["Bulk orders for weddings", "Home delivery within 5 km", "Custom gift packing"],
  toneWords: ["warm", "traditional", "trusted"],
  testimonials: [
    { quote: "We ordered 300 boxes for my daughter's wedding. Every guest asked where the kaju katli was from.", author: "Sunita Agarwal" },
    { quote: "The only ghevar my nani approves of.", author: "Aditya, Malviya Nagar" },
  ],
  photos: [],
  inspiration: [],
  language: "en",
};
