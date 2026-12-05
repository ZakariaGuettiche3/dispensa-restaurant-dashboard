import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as pkg from 'lucide-react';

const iconNames = [
  'Plus', 'Trash2', 'Save', 'Edit', 'Search', 'Filter', 'ChevronLeft', 'ChevronRight',
  'X', 'Check', 'Eye', 'Download', 'Upload', 'Printer', 'RefreshCw', 'Settings',
  'User', 'Users', 'Package', 'Box', 'Tag', 'DollarSign', 'CreditCard', 'Receipt',
  'Calendar', 'Clock', 'AlertCircle', 'Info', 'CheckCircle', 'XCircle',
  'ChevronDown', 'ChevronUp', 'Menu', 'Home', 'Bell', 'Mail', 'Shield',
  'Database', 'Server', 'Globe', 'Globe2', 'Wifi', 'Lock', 'Unlock', 'Key', 'LogOut',
  'LogIn', 'RotateCcw', 'RotateCw', 'Copy', 'Link', 'ExternalLink',
  'Star', 'Heart', 'Flag', 'Bookmark', 'Share', 'MoreHorizontal', 'MoreVertical',
  'Grid', 'List', 'Layout', 'Columns', 'Rows', 'Maximize', 'Minimize',
  'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Expand', 'Shrink',
  'ZoomIn', 'ZoomOut', 'Move', 'Crop', 'Image', 'File', 'Folder',
  'Video', 'Music', 'Mic', 'Mic2', 'MicOff', 'Speaker', 'Volume2', 'VolumeX', 'Monitor',
  'Smartphone', 'Tablet', 'Laptop', 'Cpu', 'HardDrive',
  'Cloud', 'CloudRain', 'CloudSnow', 'Sun', 'Moon', 'Droplet', 'Flame',
  'Wind', 'Zap', 'Battery', 'Signal', 'WifiOff', 'Bluetooth', 'Usb',
  'Camera', 'Headphones', 'MonitorX',
  'PrinterCheck', 'Scan', 'Barcode', 'QrCode', 'Fingerprint',
  'KeyRound', 'ShieldCheck', 'ShieldAlert', 'ShieldOff', 'LockKeyhole',
  'UnlockKeyhole', 'UserCheck', 'UserX', 'UserPlus', 'UserMinus',
  'UsersRound', 'UserCog', 'UserRound', 'UserRoundPen', 'UserRoundSearch',
  'Briefcase', 'Building', 'Store', 'Factory', 'Warehouse', 'Truck',
  'Plane', 'Ship', 'Train', 'Bus', 'Car', 'Bike',
  'MapPin', 'Navigation', 'Compass', 'Route', 'Map', 'Languages',
  'Book', 'BookOpen', 'BookMarked', 'Library',
  'GraduationCap', 'Award', 'Medal', 'Trophy', 'Crown',
  'Gem', 'Diamond', 'Sparkles', 'StarHalf', 'HeartHandshake', 'Handshake',
  'Hand', 'ThumbsUp', 'ThumbsDown', 'Smile', 'Frown', 'Meh', 'Ghost',
  'Skull', 'Bot', 'Cpu', 'HardDrive', 'Database',
  'Server', 'Network', 'Wifi', 'Signal', 'Battery', 'Plug',
  'Cable', 'Antenna', 'Satellite',
  'Binoculars', 'Telescope', 'Microscope', 'TestTube',
  'Pill', 'Syringe', 'Bandage', 'Stethoscope', 'Thermometer', 'HeartPulse',
  'Activity', 'Brain', 'Dna',
  'LayoutDashboard', 'ReceiptText', 'ChartNoAxesColumnIncreasing', 'WalletCards',
  'Wheat', 'CookingPot', 'Boxes', 'Wallet', 'Inbox', 'ShoppingBag', 'History', 'Palette',
];

const ICONS = {};

for (const name of iconNames) {
  const Component = pkg[name];
  if (!Component) {
    console.error(`Icon "${name}" not found in lucide-react`);
    process.exit(1);
  }
  const element = React.createElement(Component, { 
    size: 24, 
    strokeWidth: 2, 
    strokeLinecap: 'round', 
    strokeLinejoin: 'round', 
    fill: 'none' 
  });
  const svg = renderToStaticMarkup(element);
  // Extract just the inner content (paths, etc.) from the SVG
  const match = svg.match(/<svg[^>]*>([\s\S]*)<\/svg>/);
  ICONS[name] = match ? match[1].trim() : '';
}

console.log(JSON.stringify(ICONS, null, 2));