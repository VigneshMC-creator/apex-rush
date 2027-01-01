/** Settings that have been chosen but not saved yet. Nothing heavy happens while someone is
 * still choosing. Save then applies all of it at once. */
export type Choice={value:unknown;apply:()=>void};
export type Draft=ReadonlyMap<string,Choice>;
export const emptyDraft:Draft=new Map();
/** Notes a choice, or forgets it when it is back to what is already in use. */
export function choose(draft:Draft,key:string,now:unknown,value:unknown,apply:()=>void):Draft{
  const next=new Map(draft);next.delete(key);if(!Object.is(now,value))next.set(key,{value,apply});return next;
}
export function applyDraft(draft:Draft){for(const {apply} of draft.values())apply();return draft.size}
