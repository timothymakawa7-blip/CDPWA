// Icon artwork from Lucide (ISC). See icons.LICENSE.txt.
import { createElement } from 'react'
import type { ComponentType, SVGProps } from 'react'

type IconProps = SVGProps<SVGSVGElement> & { size?: number | string }
export type IconComponent = ComponentType<IconProps>

function icon(elements: [string, Record<string, string>][]): IconComponent {
  return function Icon({ size = 24, strokeWidth = 2, ...props }: IconProps) {
    return <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24"
      fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round"
      aria-hidden="true" {...props}>{elements.map(([tag, attributes]) => createElement(tag, attributes))}</svg>
  }
}

export const Activity = icon([["path",{"d":"M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2","key":"169zse"}]])
export const AlertCircle = icon([["circle",{"cx":"12","cy":"12","r":"10","key":"1mglay"}],["line",{"x1":"12","x2":"12","y1":"8","y2":"12","key":"1pkeuh"}],["line",{"x1":"12","x2":"12.01","y1":"16","y2":"16","key":"4dfq90"}]])
export const BadgeCheck = icon([["path",{"d":"M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z","key":"3c2336"}],["path",{"d":"m9 12 2 2 4-4","key":"dzmm74"}]])
export const Bell = icon([["path",{"d":"M10.268 21a2 2 0 0 0 3.464 0","key":"vwvbt9"}],["path",{"d":"M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326","key":"11g9vi"}]])
export const CalendarDays = icon([["path",{"d":"M8 2v4","key":"1cmpym"}],["path",{"d":"M16 2v4","key":"4m81vk"}],["rect",{"width":"18","height":"18","x":"3","y":"4","rx":"2","key":"1hopcy"}],["path",{"d":"M3 10h18","key":"8toen8"}],["path",{"d":"M8 14h.01","key":"6423bh"}],["path",{"d":"M12 14h.01","key":"1etili"}],["path",{"d":"M16 14h.01","key":"1gbofw"}],["path",{"d":"M8 18h.01","key":"lrp35t"}],["path",{"d":"M12 18h.01","key":"mhygvu"}],["path",{"d":"M16 18h.01","key":"kzsmim"}]])
export const CalendarPlus = icon([["path",{"d":"M8 2v4","key":"1cmpym"}],["path",{"d":"M16 2v4","key":"4m81vk"}],["path",{"d":"M21 13V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h8","key":"3spt84"}],["path",{"d":"M3 10h18","key":"8toen8"}],["path",{"d":"M16 19h6","key":"xwg31i"}],["path",{"d":"M19 16v6","key":"tddt3s"}]])
export const Check = icon([["path",{"d":"M20 6 9 17l-5-5","key":"1gmf2c"}]])
export const ChevronDown = icon([["path",{"d":"m6 9 6 6 6-6","key":"qrunsl"}]])
export const ChevronRight = icon([["path",{"d":"m9 18 6-6-6-6","key":"mthhwq"}]])
export const ClipboardCheck = icon([["rect",{"width":"8","height":"4","x":"8","y":"2","rx":"1","ry":"1","key":"tgr4d6"}],["path",{"d":"M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2","key":"116196"}],["path",{"d":"m9 14 2 2 4-4","key":"df797q"}]])
export const ClipboardList = icon([["rect",{"width":"8","height":"4","x":"8","y":"2","rx":"1","ry":"1","key":"tgr4d6"}],["path",{"d":"M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2","key":"116196"}],["path",{"d":"M12 11h4","key":"1jrz19"}],["path",{"d":"M12 16h4","key":"n85exb"}],["path",{"d":"M8 11h.01","key":"1dfujw"}],["path",{"d":"M8 16h.01","key":"18s6g9"}]])
export const ClipboardPlus = icon([["rect",{"width":"8","height":"4","x":"8","y":"2","rx":"1","ry":"1","key":"tgr4d6"}],["path",{"d":"M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2","key":"116196"}],["path",{"d":"M9 14h6","key":"159ibu"}],["path",{"d":"M12 17v-6","key":"1y8rbf"}]])
export const Clock4 = icon([["circle",{"cx":"12","cy":"12","r":"10","key":"1mglay"}],["polyline",{"points":"12 6 12 12 16 14","key":"68esgv"}]])
export const Download = icon([["path",{"d":"M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4","key":"ih7n3h"}],["polyline",{"points":"7 10 12 15 17 10","key":"2ggqvy"}],["line",{"x1":"12","x2":"12","y1":"15","y2":"3","key":"1vk2je"}]])
export const FileText = icon([["path",{"d":"M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z","key":"1rqfz7"}],["path",{"d":"M14 2v4a2 2 0 0 0 2 2h4","key":"tnqrlb"}],["path",{"d":"M10 9H8","key":"b1mrlr"}],["path",{"d":"M16 13H8","key":"t4e002"}],["path",{"d":"M16 17H8","key":"z1uh3a"}]])
export const HeartHandshake = icon([["path",{"d":"M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z","key":"c3ymky"}],["path",{"d":"M12 5 9.04 7.96a2.17 2.17 0 0 0 0 3.08c.82.82 2.13.85 3 .07l2.07-1.9a2.82 2.82 0 0 1 3.79 0l2.96 2.66","key":"4oyue0"}],["path",{"d":"m18 15-2-2","key":"60u0ii"}],["path",{"d":"m15 18-2-2","key":"6p76be"}]])
export const HeartPulse = icon([["path",{"d":"M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z","key":"c3ymky"}],["path",{"d":"M3.22 12H9.5l.5-1 2 4.5 2-7 1.5 3.5h5.27","key":"1uw2ng"}]])
export const LayoutDashboard = icon([["rect",{"width":"7","height":"9","x":"3","y":"3","rx":"1","key":"10lvy0"}],["rect",{"width":"7","height":"5","x":"14","y":"3","rx":"1","key":"16une8"}],["rect",{"width":"7","height":"9","x":"14","y":"12","rx":"1","key":"1hutg5"}],["rect",{"width":"7","height":"5","x":"3","y":"16","rx":"1","key":"ldoo1y"}]])
export const LifeBuoy = icon([["circle",{"cx":"12","cy":"12","r":"10","key":"1mglay"}],["path",{"d":"m4.93 4.93 4.24 4.24","key":"1ymg45"}],["path",{"d":"m14.83 9.17 4.24-4.24","key":"1cb5xl"}],["path",{"d":"m14.83 14.83 4.24 4.24","key":"q42g0n"}],["path",{"d":"m9.17 14.83-4.24 4.24","key":"bqpfvv"}],["circle",{"cx":"12","cy":"12","r":"4","key":"4exip2"}]])
export const LoaderCircle = icon([["path",{"d":"M21 12a9 9 0 1 1-6.219-8.56","key":"13zald"}]])
export const LockKeyhole = icon([["circle",{"cx":"12","cy":"16","r":"1","key":"1au0dj"}],["rect",{"x":"3","y":"10","width":"18","height":"12","rx":"2","key":"6s8ecr"}],["path",{"d":"M7 10V7a5 5 0 0 1 10 0v3","key":"1pqi11"}]])
export const LogOut = icon([["path",{"d":"M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4","key":"1uf3rs"}],["polyline",{"points":"16 17 21 12 16 7","key":"1gabdz"}],["line",{"x1":"21","x2":"9","y1":"12","y2":"12","key":"1uyos4"}]])
export const MapPin = icon([["path",{"d":"M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0","key":"1r0f0z"}],["circle",{"cx":"12","cy":"10","r":"3","key":"ilqhr7"}]])
export const Menu = icon([["line",{"x1":"4","x2":"20","y1":"12","y2":"12","key":"1e0a9i"}],["line",{"x1":"4","x2":"20","y1":"6","y2":"6","key":"1owob3"}],["line",{"x1":"4","x2":"20","y1":"18","y2":"18","key":"yk5zj1"}]])
export const MessageCircle = icon([["path",{"d":"M7.9 20A9 9 0 1 0 4 16.1L2 22Z","key":"vv11sd"}]])
export const Moon = icon([["path",{"d":"M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z","key":"a7tn18"}]])
export const Plus = icon([["path",{"d":"M5 12h14","key":"1ays0h"}],["path",{"d":"M12 5v14","key":"s699le"}]])
export const Search = icon([["circle",{"cx":"11","cy":"11","r":"8","key":"4ej97u"}],["path",{"d":"m21 21-4.3-4.3","key":"1qie3q"}]])
export const Send = icon([["path",{"d":"M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z","key":"1ffxy3"}],["path",{"d":"m21.854 2.147-10.94 10.939","key":"12cjpa"}]])
export const Settings2 = icon([["path",{"d":"M20 7h-9","key":"3s1dr2"}],["path",{"d":"M14 17H5","key":"gfn3mx"}],["circle",{"cx":"17","cy":"17","r":"3","key":"18b49y"}],["circle",{"cx":"7","cy":"7","r":"3","key":"dfmy0x"}]])
export const ShieldCheck = icon([["path",{"d":"M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z","key":"oel41y"}],["path",{"d":"m9 12 2 2 4-4","key":"dzmm74"}]])
export const Star = icon([["path",{"d":"M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z","key":"r04s7s"}]])
export const Stethoscope = icon([["path",{"d":"M11 2v2","key":"1539x4"}],["path",{"d":"M5 2v2","key":"1yf1q8"}],["path",{"d":"M5 3H4a2 2 0 0 0-2 2v4a6 6 0 0 0 12 0V5a2 2 0 0 0-2-2h-1","key":"rb5t3r"}],["path",{"d":"M8 15a6 6 0 0 0 12 0v-3","key":"x18d4x"}],["circle",{"cx":"20","cy":"10","r":"2","key":"ts1r5v"}]])
export const Sun = icon([["circle",{"cx":"12","cy":"12","r":"4","key":"4exip2"}],["path",{"d":"M12 2v2","key":"tus03m"}],["path",{"d":"M12 20v2","key":"1lh1kg"}],["path",{"d":"m4.93 4.93 1.41 1.41","key":"149t6j"}],["path",{"d":"m17.66 17.66 1.41 1.41","key":"ptbguv"}],["path",{"d":"M2 12h2","key":"1t8f8n"}],["path",{"d":"M20 12h2","key":"1q8mjw"}],["path",{"d":"m6.34 17.66-1.41 1.41","key":"1m8zz5"}],["path",{"d":"m19.07 4.93-1.41 1.41","key":"1shlcs"}]])
export const Trash2 = icon([["path",{"d":"M3 6h18","key":"d0wm0j"}],["path",{"d":"M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6","key":"4alrt4"}],["path",{"d":"M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2","key":"v07s0e"}],["line",{"x1":"10","x2":"10","y1":"11","y2":"17","key":"1uufr5"}],["line",{"x1":"14","x2":"14","y1":"11","y2":"17","key":"xtxkd"}]])
export const Upload = icon([["path",{"d":"M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4","key":"ih7n3h"}],["polyline",{"points":"17 8 12 3 7 8","key":"t8dd8p"}],["line",{"x1":"12","x2":"12","y1":"3","y2":"15","key":"widbto"}]])
export const Users = icon([["path",{"d":"M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2","key":"1yyitq"}],["circle",{"cx":"9","cy":"7","r":"4","key":"nufk8"}],["path",{"d":"M22 21v-2a4 4 0 0 0-3-3.87","key":"kshegd"}],["path",{"d":"M16 3.13a4 4 0 0 1 0 7.75","key":"1da9ce"}]])
export const Video = icon([["path",{"d":"m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5","key":"ftymec"}],["rect",{"x":"2","y":"6","width":"14","height":"12","rx":"2","key":"158x01"}]])
export const X = icon([["path",{"d":"M18 6 6 18","key":"1bl5f8"}],["path",{"d":"m6 6 12 12","key":"d8bk6v"}]])
