export function skyDirection(time:"day"|"evening"|"night"):[number,number,number]{
  if(time==="night")return [.14,.211,-1];
  return time==="evening"?[-.182,.179,-1]:[.24,.225,-.9];
}
