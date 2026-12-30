export function skyDirection(time:"day"|"evening"|"night"):[number,number,number]{
  if(time==="night")return [.14,.211,-1];
  return time==="evening"?[-.182,.25344,-1]:[.52,.74,-.86];
}
