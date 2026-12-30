// Copies the system icons of this Mac for the garage computer. They are Apple's artwork, so the
// folder stays out of the repository; without it the computer draws its own icons.
import {execFileSync} from 'node:child_process';
import {existsSync,mkdirSync} from 'node:fs';
const out=new URL('../src/assets/mac/',import.meta.url).pathname,sys='/System/Applications/',core='/System/Library/CoreServices/',types=core+'CoreTypes.bundle/Contents/Resources/';
const ICONS={finder:core+'Finder.app/Contents/Resources/Finder.icns',cv:sys+'Preview.app/Contents/Resources/AppIcon.icns',notes:sys+'Notes.app/Contents/Resources/AppIcon.icns',term:sys+'Utilities/Terminal.app/Contents/Resources/Terminal.icns',mail:sys+'Mail.app/Contents/Resources/ApplicationIcon.icns',settings:sys+'System Settings.app/Contents/Resources/Settings.icns',folder:types+'GenericFolderIcon.icns',doc:types+'GenericDocumentIcon.icns',imac:types+'com.apple.imac-2021-silver.icns',caution:types+'AlertCautionBadgeIcon.icns'};
mkdirSync(out,{recursive:true});
for(const [name,file] of Object.entries(ICONS))if(existsSync(file))execFileSync('sips',['-s','format','png','-z','256','256',file,'--out',out+name+'.png'],{stdio:'ignore'});
try{execFileSync('swift',[new URL('./apple-logo.swift',import.meta.url).pathname,out+'apple.png'],{stdio:'ignore'})}catch{}
