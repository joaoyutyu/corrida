// Reflexo planar na água: renderiza a cena espelhada numa textura e projeta sobre a superfície.
// Cada plano (água e poças) tem sua própria câmera espelhada e textura.
function criarPlano(wave) {
    const uniforms = {
        reflMap: { value: null }, reflMatrix: { value: new THREE.Matrix4() },
        reflTime: { value: 0 }, reflStrength: { value: 0 },
        reflHeight: { value: 0 }, reflWaveScale: { value: wave },
        refrMap: { value: null }, refrStrength: { value: 0 }, refrResolution: { value: new THREE.Vector2(1, 1) }
    };
    const mirror = new THREE.PerspectiveCamera();
    const size = new THREE.Vector2(), position = new THREE.Vector3(), water = new THREE.Vector3();
    const target = new THREE.Vector3(), plane = new THREE.Plane(), clip = new THREE.Vector4(), q = new THREE.Vector4();
    let buffer = null;

    function patch(material) {
        const previous = material.onBeforeCompile;
        const key = material.customProgramCacheKey();
        material.onBeforeCompile = (shader, renderer) => {
            previous.call(material, shader, renderer);
            Object.assign(shader.uniforms, uniforms);
            shader.vertexShader = 'uniform mat4 reflMatrix;\nvarying vec4 vRefl;\nvarying vec3 vReflPos;\n' +
                shader.vertexShader.replace('#include <project_vertex>', `
                    #include <project_vertex>
                    vec4 reflWorld = modelMatrix * vec4(transformed, 1.0);
                    vReflPos = reflWorld.xyz;
                    vRefl = reflMatrix * reflWorld;`);
            shader.fragmentShader = `uniform sampler2D reflMap, refrMap;
                uniform float refrStrength;
                uniform vec2 refrResolution;
                uniform float reflTime, reflStrength, reflHeight, reflWaveScale;
                varying vec4 vRefl;
                varying vec3 vReflPos;
                float ondaHash(vec2 p) {
                    vec3 q = fract(vec3(p.xyx) * 0.1031);
                    q += dot(q, q.yzx + 33.33);
                    return fract((q.x + q.y) * q.z);
                }
                float ondaRuido(vec2 p) {
                    vec2 i = floor(p), f = fract(p);
                    f = f * f * (3.0 - 2.0 * f);
                    return mix(mix(ondaHash(i), ondaHash(i + vec2(1, 0)), f.x),
                               mix(ondaHash(i + vec2(0, 1)), ondaHash(i + vec2(1, 1)), f.x), f.y);
                }
                ` + shader.fragmentShader.replace('#include <tonemapping_fragment>', `
                    vec2 reflP = vReflPos.xz * 0.12;
                    vec2 reflWave = (vec2(
                        ondaRuido(reflP + reflTime * 0.6) + ondaRuido(reflP * 2.7 - reflTime * 0.9),
                        ondaRuido(reflP + 31.0 - reflTime * 0.5) + ondaRuido(reflP * 2.7 + 17.0 + reflTime * 0.8)) - 1.0) * reflWaveScale;
                    float reflFresnel = 0.2 + 0.8 * pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
                    vec3 reflColor = texture2D(reflMap, vRefl.xy / vRefl.w + reflWave).rgb;
                    // Refração: o que está sob a água aparece distorcido pelas ondas
                    if (refrStrength > 0.0) {
                        vec3 fundo = texture2D(refrMap, gl_FragCoord.xy / refrResolution + reflWave * 1.6).rgb
                            * vec3(0.55, 0.85, 0.9);
                        // cáusticas: filetes de luz no fundo
                        vec2 c = vReflPos.xz * 0.35 + reflWave * 40.0;
                        float caustica = pow(1.0 - abs(ondaRuido(c + reflTime * 0.7) - ondaRuido(c * 1.3 - reflTime * 0.5)), 8.0);
                        fundo += caustica * 0.16;
                        gl_FragColor.rgb = mix(gl_FragColor.rgb, fundo, refrStrength * (1.0 - reflFresnel * 0.5));
                        gl_FragColor.a = 1.0;
                    }
                    gl_FragColor.rgb = mix(gl_FragColor.rgb, reflColor, reflFresnel * reflStrength * step(abs(vReflPos.y - reflHeight), 0.6));
                    #include <tonemapping_fragment>`);
        };
        material.customProgramCacheKey = () => key + '-reflexo';
        material.needsUpdate = true;
    }

    function reflect(renderer, scene, camera, meshes, height, scale) {
        water.set(0, height, 0);
        uniforms.reflHeight.value = height;
        camera.updateMatrixWorld();
        position.setFromMatrixPosition(camera.matrixWorld);
        if (position.y <= water.y) return false;

        renderer.getDrawingBufferSize(size).multiplyScalar(scale).floor();
        if (!buffer) buffer = new THREE.WebGLRenderTarget(size.x, size.y);
        else if (buffer.width !== size.x || buffer.height !== size.y) buffer.setSize(size.x, size.y);

        camera.getWorldDirection(target).add(position);
        target.y = 2 * water.y - target.y;
        mirror.position.set(position.x, 2 * water.y - position.y, position.z);
        mirror.up.set(0, 1, 0).applyQuaternion(camera.quaternion);
        mirror.up.y *= -1;
        mirror.lookAt(target);
        mirror.far = camera.far;
        mirror.updateMatrixWorld();
        mirror.projectionMatrix.copy(camera.projectionMatrix);

        uniforms.reflMatrix.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
            .multiply(mirror.projectionMatrix).multiply(mirror.matrixWorldInverse);

        // Plano de corte oblíquo: nada abaixo da água aparece no reflexo
        plane.set(new THREE.Vector3(0, 1, 0), -water.y).applyMatrix4(mirror.matrixWorldInverse);
        clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
        const p = mirror.projectionMatrix.elements;
        q.set((Math.sign(clip.x) + p[8]) / p[0], (Math.sign(clip.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14]);
        clip.multiplyScalar(2 / clip.dot(q));
        p[2] = clip.x; p[6] = clip.y; p[10] = clip.z + 1; p[14] = clip.w;

        const shadows = renderer.shadowMap.autoUpdate;
        renderer.shadowMap.autoUpdate = false;
        meshes.forEach(mesh => mesh.visible = false);
        uniforms.reflMap.value = null;
        renderer.setRenderTarget(buffer);
        renderer.clear();
        renderer.render(scene, mirror);
        renderer.setRenderTarget(null);
        meshes.forEach(mesh => mesh.visible = true);
        renderer.shadowMap.autoUpdate = shadows;
        uniforms.reflMap.value = buffer.texture;
        return true;
    }

    return { patch, reflect, uniforms };
}

const Reflexo = (() => {
    const agua = criarPlano(0.018), pocas = criarPlano(0.004); // poças quase sem ondas
    const found = new WeakMap(), puddles = new WeakMap();
    const eye = new THREE.Vector3(), height = new THREE.Vector3(), screen = new THREE.Vector2();
    let below = null;

    // Desenha a cena sem a água, para servir de "fundo" à refração
    function refract(renderer, scene, camera, meshes, scale) {
        renderer.getDrawingBufferSize(screen);
        agua.uniforms.refrResolution.value.copy(screen);
        const width = Math.floor(screen.x * scale), tall = Math.floor(screen.y * scale);
        if (!below) below = new THREE.WebGLRenderTarget(width, tall);
        else if (below.width !== width || below.height !== tall) below.setSize(width, tall);
        const shadows = renderer.shadowMap.autoUpdate;
        meshes.forEach(mesh => mesh.visible = false);
        agua.uniforms.refrMap.value = null;
        renderer.setRenderTarget(below);
        renderer.clear();
        renderer.render(scene, camera);
        renderer.setRenderTarget(null);
        meshes.forEach(mesh => mesh.visible = true);
        renderer.shadowMap.autoUpdate = shadows;
        agua.uniforms.refrMap.value = below.texture;
    }

    function waterMeshes(group) {
        if (!found.has(group)) {
            const list = [];
            group.traverse(object => {
                if (object.isMesh && (object.userData.water || object.material.userData.water)) {
                    agua.patch(object.material);
                    list.push(object);
                }
            });
            found.set(group, list);
        }
        return found.get(group);
    }

    // Poças nos trechos quase planos, alternando os lados da pista
    function addPuddles(group, points, rights, halfWidth) {
        if (puddles.has(group)) return;
        const material = new THREE.MeshStandardMaterial({
            color: 0x0b1220, roughness: 0.08, metalness: 0.4, transparent: true, opacity: 0.7,
            depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2
        });
        pocas.patch(material);
        const list = [], count = points.length;
        let last = -40, side = 1;
        for (let i = 15; i < count - 15; i++) {
            const forward = points[(i + 3) % count].clone().sub(points[(i + count - 3) % count]);
            const slope = Math.abs(forward.y) / Math.hypot(forward.x, forward.z);
            if (i - last < 35 || slope > 0.02 || Math.abs(rights[i].y) > 0.02) continue;
            forward.normalize();
            const center = points[i].clone().addScaledVector(rights[i], side * halfWidth * 0.35);
            const vertices = [], index = [], steps = 24;
            vertices.push(center.x, center.y + 0.1, center.z);
            for (let j = 0; j < steps; j++) {
                const angle = j / steps * Math.PI * 2;
                const jitter = 0.8 + 0.2 * Math.sin(angle * 3 + i) + 0.12 * Math.sin(angle * 5);
                const p = center.clone()
                    .addScaledVector(rights[i], Math.cos(angle) * halfWidth * 0.3 * jitter)
                    .addScaledVector(forward, Math.sin(angle) * 7 * jitter);
                vertices.push(p.x, p.y + 0.1, p.z);
                index.push(0, 1 + (j + 1) % steps, 1 + j);
            }
            const geometry = new THREE.BufferGeometry();
            geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
            geometry.setIndex(index);
            geometry.computeVertexNormals();
            const mesh = new THREE.Mesh(geometry, material);
            mesh.receiveShadow = true;
            mesh.userData.center = center;
            group.add(mesh);
            list.push(mesh);
            last = i;
            side = -side;
        }
        puddles.set(group, list);
    }

    return {
        addPuddles,
        render(renderer, scene, camera, group, quality) {
            const scale = quality === 'high' ? 0.5 : 0.3;
            const time = performance.now() * 0.001;
            const meshes = waterMeshes(group);
            let active = false;
            agua.uniforms.refrStrength.value = 0; // desligada nas passadas espelhadas
            if (quality !== 'low' && FX.on('reflect') && meshes.length > 0) {
                meshes[0].getWorldPosition(height);
                active = agua.reflect(renderer, scene, camera, meshes, height.y, scale);
            }
            agua.uniforms.reflStrength.value = active ? 0.8 : 0;
            agua.uniforms.reflTime.value = time;

            // reflete na altura da poça mais próxima da câmera
            const list = puddles.get(group) || [];
            camera.getWorldPosition(eye);
            list.forEach(mesh => mesh.visible = FX.on('puddles'));
            let near = null, best = 150;
            list.forEach(mesh => {
                const distance = mesh.userData.center.distanceTo(eye);
                if (distance < best) { best = distance; near = mesh; }
            });
            const wet = quality !== 'low' && FX.on('puddles') && near !== null &&
                pocas.reflect(renderer, scene, camera, list, near.userData.center.y + 0.1, scale);
            pocas.uniforms.reflStrength.value = wet ? 0.9 : 0;
            pocas.uniforms.reflTime.value = time;
            if (quality !== 'low' && FX.on('refract') && meshes.length > 0) {
                refract(renderer, scene, camera, meshes, scale * 1.5);
                agua.uniforms.refrStrength.value = 0.75;
            }
            renderer.render(scene, camera);
        }
    };
})();
