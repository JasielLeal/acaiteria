/** Valores monetários são sempre inteiros em centavos. */
export type Category = "acai" | "bebida" | "outro";
export type PaymentMethod = "pix" | "dinheiro" | "debito" | "credito";
export type SaleStatus = "concluida" | "cancelada";

export type StockUse = { stockId: string; qty: number };

export type Product = {
  id: string;
  name: string;
  category: Category;
  /** No açaí é o preço do quilo; nos demais, o da unidade. */
  price: number;
  stockUse: StockUse[];
  active: boolean;
};

export type Topping = {
  id: string;
  name: string;
  stockId: string | null;
  portion: number;
  active: boolean;
};

export type StockItem = { id: string; name: string; unit: string; qty: number; min: number };

export type SaleItem = {
  key: string;
  productId: string;
  name: string;
  category: Category;
  qty: number;
  /** Peso em gramas do açaí; zero em item vendido por unidade. */
  grams: number;
  basePrice: number;
  unitPrice: number;
  toppings: { id: string; name: string }[];
  note: string;
  stockUse: StockUse[];
};

export type Sale = {
  id: string;
  number: number;
  createdAt: number;
  items: SaleItem[];
  subtotal: number;
  discount: number;
  total: number;
  payment: PaymentMethod;
  received: number;
  status: SaleStatus;
  attendant: string;
  sessionId: string | null;
  customerId: string | null;
  customerName: string;
  stampsDelta: number;
};

export type Movement = { id: string; type: "sangria" | "suprimento"; amount: number; reason: string; at: number };

export type Session = {
  id: string;
  openedAt: number;
  openedBy: string;
  openingCash: number;
  movements: Movement[];
  closedAt: number | null;
  countedCash: number | null;
  expectedCash: number | null;
};

export type Expense = {
  id: string;
  createdAt: number;
  description: string;
  category: string;
  amount: number;
  fromDrawer: boolean;
  sessionId: string | null;
};

export type Customer = { id: string; name: string; phone: string; stamps: number; purchases?: number; spent?: number };

export type Role = "admin" | "atendente";
export const ROLE: Record<Role, string> = { admin: "Administrador", atendente: "Atendente" };
export type User = { id: string; name: string; username: string; role: Role };

export type Settings = {
  shopName: string;
  dailyGoal: number;
  loyaltyEnabled: boolean;
  loyaltyGoal: number;
  /** Até quantos gramas o açaí de prêmio sai de graça. */
  loyaltyGrams: number;
};

export type Data = {
  version: 1;
  /** Quem está conectado (vem do servidor). */
  me?: User;
  settings: Settings;
  users: User[];
  products: Product[];
  toppings: Topping[];
  stock: StockItem[];
  sales: Sale[];
  sessions: Session[];
  expenses: Expense[];
  customers: Customer[];
};

/** O navegador manda só o que foi escolhido; o servidor calcula os preços. */
export type NewSale = {
  id: string;
  items: { productId: string; qty: number; grams: number; toppingIds: string[]; note: string }[];
  discount: number;
  payment: PaymentMethod;
  received: number;
  customerId: string | null;
  newCustomer: { name: string; phone: string } | null;
  customerName: string;
  redeem: boolean;
};

export type State = { needsSetup: boolean; shopName: string; data: Data | null };
export type Result<T = undefined> = { ok: true; state: State; value: T } | { ok: false; error: string };
