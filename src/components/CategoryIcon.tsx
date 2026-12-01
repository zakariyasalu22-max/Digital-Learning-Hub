import React from 'react';
import {
  BookOpenCheck,
  Briefcase,
  Calculator,
  Compass,
  Cpu,
  Film,
  Globe2,
  Languages,
  Megaphone,
  Sparkles,
} from 'lucide-react';

interface CategoryIconProps {
  name: string;
  className?: string;
}

export const CategoryIcon: React.FC<CategoryIconProps> = ({ name, className = 'w-5 h-5' }) => {
  switch (name) {
    case 'Megaphone':
      return <Megaphone className={className} />;
    case 'Film':
      return <Film className={className} />;
    case 'Sparkles':
      return <Sparkles className={className} />;
    case 'Calculator':
      return <Calculator className={className} />;
    case 'Cpu':
      return <Cpu className={className} />;
    case 'BookOpenCheck':
      return <BookOpenCheck className={className} />;
    case 'Languages':
      return <Languages className={className} />;
    case 'Globe2':
      return <Globe2 className={className} />;
    case 'Briefcase':
      return <Briefcase className={className} />;
    case 'Compass':
    default:
      return <Compass className={className} />;
  }
};
