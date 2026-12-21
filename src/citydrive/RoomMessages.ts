export const chatLimit=280;
export type RoomMessage={id:string;name:string;text:string;mine:boolean};
export function sanitizeChat(value:unknown){
  if(typeof value!=="string")return "";
  return Array.from(value.replace(/[\p{Cc}\p{Cf}]/gu," ").trim()).slice(0,chatLimit).join("").trim();
}
