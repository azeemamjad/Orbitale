import {createElement,BookOpen,Upload,Plus,ShieldCheck,Pause,Play,Volume2,VolumeX,Maximize,Minimize,X,MapPin,ArrowRight,ArrowLeft,Star,Trash2,House,RotateCcw,LockKeyhole,Globe2,Download,Check,Music2,Share,Settings,Map,FolderDown,UserRound,Smartphone,Film,ChevronRight,Plane,Route,EyeOff,Menu,FolderOpen,Info,CalendarDays} from 'lucide'
const icons={BookOpen,Upload,Plus,ShieldCheck,Pause,Play,Volume2,VolumeX,Maximize,Minimize,X,MapPin,ArrowRight,ArrowLeft,Star,Trash2,House,RotateCcw,LockKeyhole,Globe2,Download,Check,Music2,Share,Settings,Map,FolderDown,UserRound,Smartphone,Film,ChevronRight,Plane,Route,EyeOff,Menu,FolderOpen,Info,CalendarDays}
export function icon(name,size=20){
  const el=createElement(icons[name])
  el.setAttribute('width',size);el.setAttribute('height',size)
  el.setAttribute('aria-hidden','true')
  el.setAttribute('stroke-width','1.8')
  if(['Play','Pause'].includes(name))el.setAttribute('fill','currentColor')
  return el.outerHTML
}
