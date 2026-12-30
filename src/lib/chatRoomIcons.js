import {
  Hash, MessageSquare, Users, Briefcase, HardHat, Hammer, Truck, Wrench,
  Clipboard, Calendar, FileText, DollarSign, ShoppingCart, Coffee, Flag, Star,
  Bell, Package, Ruler, Scissors, SprayCan, Frame, BookOpen, Home, Building2,
  Heart, Sparkles, Zap, AlertTriangle, Lightbulb, Palette, Clock, GraduationCap,
  Target, Megaphone, Car, MapPin, Phone, Mail, Camera, Image as ImageIcon,
  ShieldCheck, Boxes, ThumbsUp,
} from "lucide-react";

// Icons an admin can put on a chat room. Only the name is saved on the room
// record, so the list can grow without touching stored data.
export const CHAT_ROOM_ICONS = [
  { name: "Hash", Icon: Hash },
  { name: "MessageSquare", Icon: MessageSquare },
  { name: "Users", Icon: Users },
  { name: "Briefcase", Icon: Briefcase },
  { name: "HardHat", Icon: HardHat },
  { name: "Hammer", Icon: Hammer },
  { name: "Truck", Icon: Truck },
  { name: "Wrench", Icon: Wrench },
  { name: "Clipboard", Icon: Clipboard },
  { name: "Calendar", Icon: Calendar },
  { name: "FileText", Icon: FileText },
  { name: "DollarSign", Icon: DollarSign },
  { name: "ShoppingCart", Icon: ShoppingCart },
  { name: "Package", Icon: Package },
  { name: "Boxes", Icon: Boxes },
  { name: "Ruler", Icon: Ruler },
  { name: "Scissors", Icon: Scissors },
  { name: "SprayCan", Icon: SprayCan },
  { name: "Frame", Icon: Frame },
  { name: "Coffee", Icon: Coffee },
  { name: "BookOpen", Icon: BookOpen },
  { name: "GraduationCap", Icon: GraduationCap },
  { name: "Lightbulb", Icon: Lightbulb },
  { name: "Target", Icon: Target },
  { name: "Flag", Icon: Flag },
  { name: "Star", Icon: Star },
  { name: "Heart", Icon: Heart },
  { name: "Sparkles", Icon: Sparkles },
  { name: "Zap", Icon: Zap },
  { name: "Bell", Icon: Bell },
  { name: "Megaphone", Icon: Megaphone },
  { name: "AlertTriangle", Icon: AlertTriangle },
  { name: "ShieldCheck", Icon: ShieldCheck },
  { name: "ThumbsUp", Icon: ThumbsUp },
  { name: "Home", Icon: Home },
  { name: "Building2", Icon: Building2 },
  { name: "MapPin", Icon: MapPin },
  { name: "Car", Icon: Car },
  { name: "Phone", Icon: Phone },
  { name: "Mail", Icon: Mail },
  { name: "Camera", Icon: Camera },
  { name: "Image", Icon: ImageIcon },
  { name: "Palette", Icon: Palette },
  { name: "Clock", Icon: Clock },
];

const ICON_MAP = Object.fromEntries(CHAT_ROOM_ICONS.map(({ name, Icon }) => [name, Icon]));

// Returns the icon component for a stored name, or null when the room has none.
export function getRoomIcon(name) {
  if (!name) return null;
  return ICON_MAP[name] || null;
}