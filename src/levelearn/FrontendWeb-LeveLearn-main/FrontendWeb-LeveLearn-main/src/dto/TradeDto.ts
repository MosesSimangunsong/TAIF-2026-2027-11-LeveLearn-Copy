export interface TradeDto {
  id: number;
  title: string;
  description: string;
  image: string;
  category: string; // AVATAR, FRAME, REWARD
  requiredBadgeType?: string;
  priceInPoints: number;
  createdAt?: string;
}

export interface AddTradeDto {
  title: string;
  image: string;
  description: string;
  category: string;
  priceInPoints: number;
  requiredBadgeType: string;
}

export interface UpdateTradeDto {
  title?: string;
  image?: string;
  description?: string;
  category?: string;
  priceInPoints?: number;
  requiredBadgeType?: string;
}