export const nicknameLimit=24;
export const defaultNickname="Driver";
export function normalizeNickname(value:unknown):string{
  if(typeof value!=="string")return defaultNickname;
  const clean=value.replace(/[\p{Cc}\p{Cf}]/gu,"").trim().replace(/\s+/g," ");
  return Array.from(clean).slice(0,nicknameLimit).join("").trim()||defaultNickname;
}
export function savedNickname(){
  try{return normalizeNickname(localStorage.getItem("apex.nickname"))}
  catch{return defaultNickname}
}
