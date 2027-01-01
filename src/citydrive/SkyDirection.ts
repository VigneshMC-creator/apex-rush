export function skyDirection(time:"day"|"evening"|"night"):[number,number,number]{
  // High enough for the moon to light the road and throw clear shadows.
  if(time==="night")return [.34,.52,-1];
  return time==="evening"?[-.182,.25344,-1]:[.52,.74,-.86];
}
