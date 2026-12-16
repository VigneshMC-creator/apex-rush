import * as T from "three";

export function automotivePaint(source: T.MeshStandardMaterial) {
  return new T.MeshPhysicalMaterial({
    name: source.name,
    color: source.color,
    map: source.map,
    normalMap: source.normalMap,
    normalScale: source.normalScale,
    aoMap: source.aoMap,
    aoMapIntensity: source.aoMapIntensity,
    roughnessMap: source.roughnessMap,
    metalnessMap: source.metalnessMap,
    vertexColors: source.vertexColors,
    side: source.side,
    roughness: 0.31,
    metalness: source.vertexColors ? 0.28 : 0.44,
    clearcoat: 0.85,
    clearcoatRoughness: 0.16,
    envMapIntensity: 1.12,
  });
}

export function exteriorGlass(source: T.MeshStandardMaterial) {
  const glass = source.clone();
  glass.color.set("#b6cbd4");
  glass.map = source.transparent ? null : source.map;
  glass.transparent = true;
  glass.opacity = 0.58;
  glass.alphaTest = 0;
  glass.alphaMap = null;
  glass.depthWrite = false;
  glass.roughness = 0.1;
  glass.metalness = 0.08;
  glass.side = T.DoubleSide;
  glass.envMapIntensity = 1.3;
  return glass;
}

export function rubberDetail(
  source: T.MeshStandardMaterial,
  mesh: T.Mesh,
  spin: T.Object3D,
  radius: number,
  axis: "x" | "z" = "x",
) {
  const rubber = source.clone();
  const tireSpace = spin.matrixWorld.clone().invert().multiply(mesh.matrixWorld);
  const ring = axis === "x" ? "tirePoint.zy" : "tirePoint.xy";
  rubber.customProgramCacheKey = () => "rubber-tread-" + axis;
  rubber.onBeforeCompile = (shader) => {
    shader.uniforms.tireSpace = { value: tireSpace };
    shader.uniforms.tireRadius = { value: radius };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform mat4 tireSpace;\nvarying vec3 tirePoint;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\ntirePoint = (tireSpace * vec4(position, 1.0)).xyz;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float tireRadius;\nvarying vec3 tirePoint;")
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
        vec2 crossSection = ${ring} / tireRadius;
        float radial = length(crossSection);
        float angle = atan(crossSection.y, crossSection.x + 0.000001);
        float across = abs(tirePoint.${axis}) / tireRadius;
        float shoulder = smoothstep(0.76, 0.84, radial);
        float treadMask = smoothstep(0.92, 0.98, radial);
        float block = sin(angle * 33.0 + across * 25.0 + 0.7 * sin(across * 33.0));
        float fade = 1.0 - smoothstep(0.22, 0.66, length(fwidth(crossSection)) * 16.0);
        float grooves = max(
          smoothstep(0.59, 0.89, block),
          1.0 - smoothstep(0.02, 0.045, abs(across - 0.17))
        ) * fade * treadMask;
        vec3 sidewall = vec3(0.027 + 0.013 * sin(radial * 96.0) * fade);
        vec3 tread = vec3(0.044 - 0.023 * grooves);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(sidewall, tread, treadMask), shoulder);
        roughnessFactor = mix(roughnessFactor, 0.78 + 0.16 * grooves, shoulder);`,
      )
      .replace(
        "#include <metalnessmap_fragment>",
        "#include <metalnessmap_fragment>\nmetalnessFactor *= 1.0 - shoulder;",
      )
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
        vec3 surfX = dFdx(-vViewPosition);
        vec3 surfY = dFdy(-vViewPosition);
        vec3 slopeX = cross(surfY, normal);
        vec3 slopeY = cross(normal, surfX);
        float det = dot(surfX, slopeX);
        vec3 grooveSlope = slopeX * dFdx(grooves) + slopeY * dFdy(grooves);
        normal = normalize(normal - 0.00055 * grooveSlope / max(abs(det), 0.000001));`,
      );
  };
  return rubber;
}
