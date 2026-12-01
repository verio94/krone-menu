function decodeHtml(text){
 return String(text || "")
  .replace(/&nbsp;/gi," ").replace(/&amp;/gi,"&").replace(/&quot;/gi,'"')
  .replace(/&#39;|&apos;/gi,"'").replace(/&auml;/gi,"ä").replace(/&ouml;/gi,"ö")
  .replace(/&uuml;/gi,"ü").replace(/&Auml;/g,"Ä").replace(/&Ouml;/g,"Ö")
  .replace(/&Uuml;/g,"Ü").replace(/&szlig;/gi,"ß").replace(/&euro;|&#8364;/gi,"€")
  .replace(/&#(\d+);/g,(m,n)=>String.fromCodePoint(Number(n)));
}

function htmlToText(html){
 return decodeHtml(String(html || "")
  .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,"")
  .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi,"")
  .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi,"")
  .replace(/<!--[\s\S]*?-->/g,"")
  .replace(/<\/?(?:h1|h2|h3|h4|h5|h6|p|div|section|article|li|ul|ol|br|tr|td|th|header|footer)[^>]*>/gi,"\n")
  .replace(/<[^>]+>/g," "))
  .split("\n").map(x=>x.replace(/\s+/g," ").trim()).filter(Boolean).join("\n");
}

function norm(s){
 return String(s||"").toLowerCase().replace(/ä/g,"ae").replace(/ö/g,"oe")
  .replace(/ü/g,"ue").replace(/ß/g,"ss").replace(/[’‘`]/g,"'")
  .replace(/\s+/g," ").trim();
}

function extractWeinkarte(text){
 const lines=String(text||"").split("\n").map(x=>x.trim()).filter(Boolean);
 const cats=["rotwein","rotweine","weisswein","weissweine","rosewein","roseweine","schaumwein","schaumweine","prosecco","champagner"];
 const stops=["mittagstisch","empfehlungen","vorspeisen","hauptgerichte","desserts","kontaktieren sie uns","wir freuen uns auf sie","datenschutz","impressum"];
 let start=lines.findIndex(x=>norm(x)==="weinkarte");
 if(start<0) start=lines.findIndex(x=>cats.includes(norm(x)));
 if(start<0) throw new Error("La vera sezione Weinkarte non è presente nell'HTML ricevuto.");
 let end=lines.length;
 for(let i=start+3;i<lines.length;i++) if(stops.includes(norm(lines[i]))){end=i;break;}
 const result=lines.slice(start,end).join("\n");
 const n=norm(result);
 if(n.includes("rotwein empfehlung")&&n.includes("weisswein empfehlung")&&!n.includes("flasche"))
  throw new Error("Trovata la sezione Getränke delle Empfehlungen, non la vera Weinkarte.");
 return result;
}

export default async function handler(req,res){
 res.setHeader("Cache-Control","no-store, no-cache, must-revalidate, proxy-revalidate");
 res.setHeader("Pragma","no-cache");
 res.setHeader("Expires","0");
 if(req.method!=="GET") return res.status(405).json({error:"Metodo non consentito."});
 try{
  const raw=String(req.query.url||"").trim();
  const section=String(req.query.section||"").toLowerCase();
  if(!raw) return res.status(400).json({error:"Parametro url mancante."});
  const u=new URL(raw);
  if(!/^https?:$/.test(u.protocol)) return res.status(400).json({error:"Protocollo non consentito."});
  u.hash="";
  u.searchParams.set("_krone_refresh",Date.now().toString());
  const response=await fetch(u.toString(),{
   redirect:"follow",
   headers:{
    "User-Agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131 Safari/537.36",
    "Accept":"text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language":"de-DE,de;q=0.9,it;q=0.8",
    "Cache-Control":"no-cache"
   }
  });
  if(!response.ok) throw new Error("Il sito Krone ha risposto con codice "+response.status);
  const fullText=htmlToText(await response.text());
  const finalText=section==="wein"?extractWeinkarte(fullText):fullText;
  return res.status(200).json({text:finalText,section:section||"complete"});
 }catch(error){
  console.error(error);
  return res.status(500).json({error:error instanceof Error?error.message:"Errore durante la lettura del sito."});
 }
}
