// Texturas PBR procedurais (relevo, rugosidade e variação de cor) + reflexos de ambiente.
const PBR = (() => {
    const detail = { value: 1 };
    const textures = {};
    const normalMaps = {};
    const roughnessMaps = {};
    const environments = {};
    const converted = new Map();

    // Ruído procedural 3D (value noise com 3 oitavas)
    const NOISE = `
        float ruidoHash(vec3 p) {
            p = fract(p * 0.3183099 + 0.1);
            p *= 17.0;
            return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
        }
        float ruido(vec3 p) {
            vec3 i = floor(p), f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            return mix(mix(mix(ruidoHash(i), ruidoHash(i + vec3(1, 0, 0)), f.x),
                           mix(ruidoHash(i + vec3(0, 1, 0)), ruidoHash(i + vec3(1, 1, 0)), f.x), f.y),
                       mix(mix(ruidoHash(i + vec3(0, 0, 1)), ruidoHash(i + vec3(1, 0, 1)), f.x),
                           mix(ruidoHash(i + vec3(0, 1, 1)), ruidoHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
        }
        float fbm(vec3 p) {
            return ruido(p) * 0.57 + ruido(p * 2.03) * 0.29 + ruido(p * 4.01) * 0.14;
        }
    `;

    // Ruído que se repete sem emendas
    function noise(cells) {
        const grid = Array.from({ length: cells * cells }, Math.random);
        const at = (x, y) => grid[(y % cells) * cells + (x % cells)];
        const mix = (a, b, t) => a + (b - a) * t * t * (3 - 2 * t);
        return (u, v) => {
            const x = u * cells, y = v * cells, ix = Math.floor(x), iy = Math.floor(y);
            return mix(mix(at(ix, iy), at(ix + 1, iy), x - ix), mix(at(ix, iy + 1), at(ix + 1, iy + 1), x - ix), y - iy);
        };
    }

    function texture(kind) {
        if (textures[kind]) return textures[kind];
        const size = 256, canvas = document.createElement('canvas');
        canvas.width = canvas.height = size;
        const ctx = canvas.getContext('2d'), image = ctx.createImageData(size, size);
        const big = noise(6), mid = noise(24), fine = noise(96), streak = noise(128);
        for (let y = 0; y < size; y++) {
            for (let x = 0; x < size; x++) {
                const u = x / size, v = y / size;
                let h;
                if (kind === 'asphalt') h = mid(u, v) * 0.25 + fine(u, v) * 0.75;
                else if (kind === 'rock') h = big(u, v) * 0.55 + mid(u, v) * 0.3 + fine(u, v) * 0.15;
                else if (kind === 'metal') h = (x % 128 < 3 || y % 128 < 3) ? 0.1 : 0.5 + (streak(u, 0) - 0.5) * 0.25;
                else h = 0.5 + (fine(u, v) - 0.5) * 0.3;
                const i = (y * size + x) * 4;
                image.data[i] = image.data[i + 1] = image.data[i + 2] = h * 255;
                image.data[i + 3] = 255;
            }
        }
        ctx.putImageData(image, 0, 0);
        const result = new THREE.CanvasTexture(canvas);
        result.wrapS = result.wrapT = THREE.RepeatWrapping;
        result.anisotropy = 4;
        return textures[kind] = result;
    }

    // Normal map (espaço tangente) derivado do mapa de altura de cada textura
    function normalMap(kind) {
        if (normalMaps[kind]) return normalMaps[kind];
        const source = texture(kind).image, size = source.width;
        const heights = source.getContext('2d').getImageData(0, 0, size, size).data;
        const height = (x, y) => heights[(((y + size) % size) * size + (x + size) % size) * 4] / 255;
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = size;
        const ctx = canvas.getContext('2d'), image = ctx.createImageData(size, size);
        const force = { asphalt: 2, rock: 4, metal: 3, paint: 1.5 }[kind];
        const normal = new THREE.Vector3();
        for (let y = 0; y < size; y++) {
            for (let x = 0; x < size; x++) {
                normal.set((height(x - 1, y) - height(x + 1, y)) * force,
                    (height(x, y + 1) - height(x, y - 1)) * force, 1).normalize();
                const i = (y * size + x) * 4;
                image.data[i] = (normal.x * 0.5 + 0.5) * 255;
                image.data[i + 1] = (normal.y * 0.5 + 0.5) * 255;
                image.data[i + 2] = (normal.z * 0.5 + 0.5) * 255;
                image.data[i + 3] = 255;
            }
        }
        ctx.putImageData(image, 0, 0);
        const result = new THREE.CanvasTexture(canvas);
        result.wrapS = result.wrapT = THREE.RepeatWrapping;
        result.anisotropy = 4;
        return normalMaps[kind] = result;
    }

    // Roughness map: cinza 0.5 mantém o material; mais escuro = mais liso, mais claro = mais áspero
    function roughnessMap(kind) {
        if (roughnessMaps[kind]) return roughnessMaps[kind];
        const size = 256, canvas = document.createElement('canvas');
        canvas.width = canvas.height = size;
        const ctx = canvas.getContext('2d'), image = ctx.createImageData(size, size);
        const big = noise(5), mid = noise(20), fine = noise(96), streak = noise(128);
        for (let y = 0; y < size; y++) {
            for (let x = 0; x < size; x++) {
                const u = x / size, v = y / size;
                let r;
                // asfalto: manchas polidas pelos pneus + grão do agregado
                if (kind === 'asphalt') r = 0.5 + (big(u, v) - 0.5) * 0.8 + (fine(u, v) - 0.5) * 0.4;
                else if (kind === 'rock') r = 0.5 + (mid(u, v) - 0.5) * 0.5 + (fine(u, v) - 0.5) * 0.3;
                // metal: escovado, com emendas foscas
                else if (kind === 'metal') r = (x % 128 < 3 || y % 128 < 3) ? 0.9
                    : 0.45 + (streak(u, 0) - 0.5) * 0.5 + (big(u, v) - 0.5) * 0.4;
                // pintura: leves marcas de sujeira
                else r = 0.5 + (mid(u, v) - 0.5) * 0.3;
                const i = (y * size + x) * 4;
                image.data[i] = image.data[i + 1] = image.data[i + 2] = Math.min(1, Math.max(0, r)) * 255;
                image.data[i + 3] = 255;
            }
        }
        ctx.putImageData(image, 0, 0);
        const result = new THREE.CanvasTexture(canvas);
        result.wrapS = result.wrapT = THREE.RepeatWrapping;
        result.anisotropy = 4;
        return roughnessMaps[kind] = result;
    }

    // Projeção triplanar: funciona em qualquer malha, mesmo sem UV
    function addDetail(material, kind, local) {
        const [scale, bump, rough, tint] = {
            asphalt: [0.16, 0.8, 0.9, 0.45],
            rock: [0.055, 1.1, 0.5, 0.5],
            metal: [0.22, 0.6, 0.7, 0.25],
            paint: [0.9, 0.15, 0.3, 0.06]
        }[kind];
        const relevo = { asphalt: 0.08, rock: 0.9, metal: 0.05, paint: 0 }[kind]; // altura do bump
        material.extensions = { derivatives: true };
        material.onBeforeCompile = shader => {
            Object.assign(shader.uniforms, {
                pbrMap: { value: texture(kind) }, pbrNormalMap: { value: normalMap(kind) }, pbrRoughMap: { value: roughnessMap(kind) }, pbrDetail: detail,
                pbrBump: { value: relevo },
                pbrParams: { value: new THREE.Vector4(scale, bump, rough, tint) }
            });
            shader.vertexShader = 'varying vec3 vPbrPos;\n' + shader.vertexShader.replace('#include <project_vertex>', `
                #include <project_vertex>
                vec4 pbrPos = vec4(transformed, 1.0);
                #ifdef USE_INSTANCING
                    pbrPos = instanceMatrix * pbrPos;
                #endif
                ${local ? '' : 'pbrPos = modelMatrix * pbrPos;'}
                vPbrPos = pbrPos.xyz;`);
            shader.fragmentShader = `varying vec3 vPbrPos;
                uniform sampler2D pbrMap, pbrNormalMap, pbrRoughMap;
                ${local ? 'uniform mat3 normalMatrix;' : ''}
                uniform vec4 pbrParams;
                uniform float pbrDetail, pbrBump;
                ${NOISE}
                ` + shader.fragmentShader
                .replace('#include <map_fragment>', `
                    #include <map_fragment>
                    vec3 pbrW = pow(abs(normalize(cross(dFdx(vPbrPos), dFdy(vPbrPos)))), vec3(4.0));
                    pbrW /= pbrW.x + pbrW.y + pbrW.z;
                    vec3 pbrP = vPbrPos * pbrParams.x;
                    float pbrH = texture2D(pbrMap, pbrP.yz).r * pbrW.x + texture2D(pbrMap, pbrP.xz).r * pbrW.y
                        + texture2D(pbrMap, pbrP.xy).r * pbrW.z;
                    diffuseColor.rgb *= 1.0 + (pbrH - 0.5) * pbrParams.w * pbrDetail;
                    ${local ? '' : 'diffuseColor.rgb *= 1.0 + (fbm(vPbrPos * 0.045) - 0.5) * 0.6 * pbrDetail;'}`)
                .replace('#include <roughnessmap_fragment>', `
                    #include <roughnessmap_fragment>
                    vec3 pbrQ = pbrP * 0.5;
                    float pbrR = texture2D(pbrRoughMap, pbrQ.yz).g * pbrW.x + texture2D(pbrRoughMap, pbrQ.xz).g * pbrW.y
                        + texture2D(pbrRoughMap, pbrQ.xy).g * pbrW.z;
                    roughnessFactor = clamp(roughnessFactor + (pbrR - 0.5) * pbrParams.z * pbrDetail, 0.05, 1.0);`)
                .replace('#include <normal_fragment_maps>', `
                    #include <normal_fragment_maps>
                    vec2 pbrNx = texture2D(pbrNormalMap, pbrP.yz).xy * 2.0 - 1.0;
                    vec2 pbrNy = texture2D(pbrNormalMap, pbrP.xz).xy * 2.0 - 1.0;
                    vec2 pbrNz = texture2D(pbrNormalMap, pbrP.xy).xy * 2.0 - 1.0;
                    vec3 pbrTilt = vec3(0.0, pbrNx) * pbrW.x + vec3(pbrNy.x, 0.0, pbrNy.y) * pbrW.y + vec3(pbrNz, 0.0) * pbrW.z;
                    normal = normalize(normal + ${local ? 'normalMatrix' : 'mat3(viewMatrix)'} * pbrTilt * pbrParams.y * pbrDetail);
                    // Bump mapping: ondulações mais largas, calculadas pela variação de altura na tela
                    vec3 pbrB = pbrP * 0.27;
                    float pbrAlt = texture2D(pbrMap, pbrB.yz).r * pbrW.x + texture2D(pbrMap, pbrB.xz).r * pbrW.y
                        + texture2D(pbrMap, pbrB.xy).r * pbrW.z;
                    vec3 pbrSx = dFdx(-vViewPosition), pbrSy = dFdy(-vViewPosition);
                    vec3 pbrR1 = cross(pbrSy, normal), pbrR2 = cross(normal, pbrSx);
                    float pbrDet = dot(pbrSx, pbrR1);
                    vec3 pbrGrad = sign(pbrDet) * (dFdx(pbrAlt) * pbrR1 + dFdy(pbrAlt) * pbrR2) * pbrBump * pbrDetail;
                    normal = normalize(abs(pbrDet) * normal - pbrGrad);`);
        };
        material.customProgramCacheKey = () => 'pbr-' + local;
    }

    function convert(mesh, isCar) {
        let material = mesh.material;
        if (!material || Array.isArray(material) || material.userData.pbr || material.transparent) return;
        if (!material.isMeshStandardMaterial && !material.isMeshToonMaterial) return;
        if (converted.has(material)) { mesh.material = converted.get(material); return; }
        if (material.isMeshToonMaterial) {
            const water = material.color.getHex() === 0x06b6d4;
            const next = new THREE.MeshStandardMaterial({
                color: material.color, map: material.map, side: material.side,
                roughness: water ? 0.15 : 0.85, metalness: water ? 0.3 : 0.03
            });
            next.userData.water = water;
            converted.set(material, next);
            material = mesh.material = next;
        }
        material.userData.pbr = true;
        material.envMapIntensity = isCar ? 0.8 : material.metalness >= 0.4 ? 0.7 : 0.3;
        if (material.map && mesh.geometry.type === 'BufferGeometry') material.envMapIntensity = 0.5; // pista: deixa o roughness visível
        const road = material.map && mesh.geometry.type === 'BufferGeometry';
        if (!material.userData.water) {
            addDetail(material, road ? 'asphalt' : material.metalness >= 0.4 ? 'metal' : isCar ? 'paint' : 'rock', isCar);
        }
        material.needsUpdate = true;
    }

    function environment(renderer, id, hemi) {
        if (environments[id]) return environments[id];
        const geometry = new THREE.SphereGeometry(10, 32, 16);
        const colors = [], color = new THREE.Color();
        const positions = geometry.attributes.position;
        for (let i = 0; i < positions.count; i++) {
            const t = THREE.MathUtils.smoothstep(positions.getY(i), -3, 5);
            color.copy(hemi.groundColor).lerp(hemi.color, t);
            colors.push(color.r, color.g, color.b);
        }
        geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
        const room = new THREE.Scene();
        room.add(new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
        const generator = new THREE.PMREMGenerator(renderer);
        environments[id] = generator.fromScene(room).texture;
        generator.dispose();
        return environments[id];
    }

    return {
        apply(renderer, scene, trackGroup, hemi, id) {
            scene.environment = environment(renderer, id, hemi);
            hemi.intensity = 0.75;
            trackGroup.traverse(object => object.isMesh && convert(object, false));
            scene.children.filter(child => !child.isLight && child !== trackGroup && child.visible)
                .forEach(child => child.traverse(object => object.isMesh && convert(object, true)));
        },
        setQuality(quality) { detail.value = quality === 'low' ? 0 : 1; }
    };
})();
