import type { UserRole, UserStatus } from "@/types/auth";

export interface CustomerProfileDTO {
  id: string;
  name: string;
  email: string;
  mobile: string;
  role: UserRole;
  status: UserStatus;
  emailChangeSupported: false;
  lastLoginAt: string | null;
  createdAt: string;
  addressCount: number;
  wishlistCount: number;
}

export interface CustomerAddressDTO {
  id: string;
  label: string | null;
  recipientName: string;
  phone: string;
  line1: string;
  line2: string | null;
  landmark: string | null;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
}
