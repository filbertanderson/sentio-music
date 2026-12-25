import { CONFIG } from '../config';
import { checkoutId } from './checkout-text';

// All customer-facing words live here. Change a word once and it changes everywhere.
const id = {
  ...checkoutId,
  shopNow: 'Belanja sekarang', heroSub: 'Alat musik pilihan, dikirim ke seluruh Indonesia.', newArrivals: 'Produk terbaru',
  categories: 'Kategori', viewAll: 'Lihat semua', products: 'Produk', searchPlaceholder: 'Cari alat musik...', search: 'Cari',
  cart: 'Keranjang', addToCart: 'Tambah ke keranjang', inStock: 'Stok tersedia', outOfStock: 'Stok habis', stockLeft: 'Sisa stok',
  brand: 'Merek', category: 'Kategori', all: 'Semua', sort: 'Urutkan', newest: 'Terbaru', priceLow: 'Harga terendah',
  priceHigh: 'Harga tertinggi', minPrice: 'Harga min', maxPrice: 'Harga maks', apply: 'Terapkan', noResults: 'Produk tidak ditemukan.',
  cartEmpty: 'Keranjang Anda kosong.', subtotal: 'Subtotal', shippingNote: 'Ongkos kirim dihitung saat checkout.',
  checkout: 'Checkout', checkoutSoon: 'Checkout segera hadir.', remove: 'Hapus', update: 'Ubah', qty: 'Jumlah', price: 'Harga',
  specs: 'Spesifikasi', description: 'Deskripsi', next: 'Berikutnya', prev: 'Sebelumnya', footer: 'Pengiriman ke seluruh Indonesia',
  notFound: 'Halaman tidak ditemukan.', stockAdjusted: 'Jumlah disesuaikan dengan stok yang tersedia.',
};
const en: Partial<typeof id> = {
  shopNow: 'Shop now', heroSub: 'Quality instruments, shipped across Indonesia.', newArrivals: 'New arrivals',
  categories: 'Categories', viewAll: 'View all', products: 'Products', searchPlaceholder: 'Search instruments...', search: 'Search',
  cart: 'Cart', addToCart: 'Add to cart', inStock: 'In stock', outOfStock: 'Out of stock', stockLeft: 'Left in stock',
  brand: 'Brand', category: 'Category', all: 'All', sort: 'Sort by', newest: 'Newest', priceLow: 'Price: low to high',
  priceHigh: 'Price: high to low', minPrice: 'Min price', maxPrice: 'Max price', apply: 'Apply', noResults: 'No products found.',
  cartEmpty: 'Your cart is empty.', subtotal: 'Subtotal', shippingNote: 'Shipping is calculated at checkout.',
  checkout: 'Checkout', checkoutSoon: 'Checkout is coming soon.', remove: 'Remove', update: 'Update', qty: 'Qty', price: 'Price',
  specs: 'Specifications', description: 'Description', next: 'Next', prev: 'Previous', footer: 'Shipping across Indonesia',
  notFound: 'Page not found.', stockAdjusted: 'Quantity adjusted to available stock.',
};
const T = { id, en };
export const t = (k: keyof typeof id): string => T[CONFIG.storeLang]?.[k] ?? id[k];
