export interface User {
  _id: string;
  phone: string;
  /** False for a number that was typed in, which can still be corrected. */
  phoneVerified?: boolean;
  role: "user" | "owner" | "admin";
  name?: string;
  myShopId?: string | { _id: string };
  applicationStatus: "none" | "pending" | "approved" | "rejected" | "suspended";
  applicationSubmittedAt?: string;
  applicationReviewedAt?: string;
  applicationRejectionReason?: string;
  suspensionReason?: string;
  businessName?: string;
  partnerDraft?: {
    ownerName?: string;
    businessName?: string;
    shopName?: string;
    address?: string;
    coordinates?: { lat: number; lng: number };
    shopType?: "male" | "female" | "unisex";
    bufferTime?: number;
    minBookingNotice?: number;
    maxBookingNotice?: number;
    autoApproveBookings?: boolean;
    updatedAt?: string;
  };
  isPremium?: boolean;
  email?: string;
  favorites?: string[];
  gender?: string;
  avatar?: string;
  walletBalance?: number;
  isFlagged?: boolean;
  /** Missing on a server without notifications. */
  whatsappUpdates?: boolean;
  haircutReminders?: boolean;
}

export interface Service {
  _id: string;
  name: string;
  price: number;
  duration: number;
}

export interface Combo {
  _id: string;
  name: string;
  price: number;
  originalPrice: number;
  duration: number;
  items: string[]; // Service IDs
  isAvailable?: boolean;
}

export interface Shop {
  _id: string;
  name: string;
  address: string;
  image?: string;
  rating: number;
  services: Service[];
  combos?: Combo[];
  bufferTime?: number;
  minBookingNotice?: number;
  maxBookingNotice?: number;
  autoApproveBookings?: boolean;
  blockCustomBookings?: boolean;
}

export interface Barber {
  _id: string;
  name: string;
  avatar?: string;
  isAvailable?: boolean;
  startHour: string;
  endHour: string;
  breaks?: { startTime: string; endTime: string; title: string }[];
}

export interface Booking {
  _id: string;
  userId: string | User;
  shopId: string | Shop;
  barberId: Barber;
  serviceNames: string[];
  totalPrice: number;
  totalDuration: number;
  date: string;
  startTime: string;
  endTime: string;
  finalPrice?: number;
  walletCreditApplied?: number;
  amountDue?: number;
  paymentMethod?: string;
  razorpayPaymentId?: string;
  paymentOrderId?: string;
  status:
    | "upcoming"
    | "completed"
    | "cancelled"
    | "pending"
    | "checked-in"
    | "no-show"
    | "missed"
    | "blocked";
  bookingKey?: string;
  rescheduleUntil?: string;
  createdAt?: string;
}
