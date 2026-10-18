export interface ServiceWindowDecision{readonly open:boolean;readonly localWeekday:string;readonly localTime:string;readonly reason:"before_cutoff"|"after_cutoff"|"closed_day";}
export function evaluateServiceWindow(now:Date,timeZone:string,cutoffLocalTime:string,closedWeekdays:readonly string[]=["Sun"]):ServiceWindowDecision{
 const [hourText,minuteText]=cutoffLocalTime.split(":");const cutoffHour=Number(hourText),cutoffMinute=Number(minuteText);
 if(!Number.isInteger(cutoffHour)||!Number.isInteger(cutoffMinute)||cutoffHour<0||cutoffHour>23||cutoffMinute<0||cutoffMinute>59)throw new RangeError("cutoffLocalTime must be HH:mm");
 const parts=new Intl.DateTimeFormat("en-US",{timeZone,weekday:"short",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(now);
 const get=(type:Intl.DateTimeFormatPartTypes)=>parts.find(x=>x.type===type)?.value??"";
 const weekday=get("weekday"),localTime=`${get("hour")}:${get("minute")}`;
 if(closedWeekdays.includes(weekday))return{open:false,localWeekday:weekday,localTime,reason:"closed_day"};
 const [hour,minute]=localTime.split(":").map(Number),open=hour*60+minute<=cutoffHour*60+cutoffMinute;
 return{open,localWeekday:weekday,localTime,reason:open?"before_cutoff":"after_cutoff"};
}
