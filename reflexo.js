// Reflexo planar na água: renderiza a cena espelhada numa textura e projeta sobre a superfície.
const Reflexo = (() => {
    const uniforms = {
        reflMap: { value: null }, reflMatrix: { value: new THREE.Matrix4() },
        reflTime: { value: 0 }, reflStrength: { value: 0 }
    };
    const mirror = new THREE.PerspectiveCamera();
    const found = new WeakMap();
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
            shader.fragmentShader = `uniform sampler2D reflMap;
                uniform float reflTime, reflStrength;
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
                        ondaRuido(reflP + 31.0 - reflTime * 0.5) + ondaRuido(reflP * 2.7 + 17.0 + reflTime * 0.8)) - 1.0) * 0.018;
                    float reflFresnel = 0.2 + 0.8 * pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
                    vec3 reflColor = texture2D(reflMap, vRefl.xy / vRefl.w + reflWave).rgb;
                    gl_FragColor.rgb = mix(gl_FragColor.rgb, reflColor, reflFresnel * reflStrength);
                    #include <tonemapping_fragment>`);
        };
        material.customProgramCacheKey = () => key + '-reflexo';
        material.needsUpdate = true;
    }

    function waterMeshes(group) {
        if (!found.has(group)) {
            const list = [];
            group.traverse(object => {
                if (object.isMesh && (object.userData.water || object.material.userData.water)) {
                    patch(object.material);
                    list.push(object);
                }
            });
            found.set(group, list);
        }
        return found.get(group);
    }

    function reflect(renderer, scene, camera, meshes, scale) {
        meshes[0].getWorldPosition(water);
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

    return {
        render(renderer, scene, camera, group, quality) {
            const meshes = waterMeshes(group);
            const active = quality !== 'low' && meshes.length > 0 &&
                reflect(renderer, scene, camera, meshes, quality === 'high' ? 0.5 : 0.3);
            uniforms.reflStrength.value = active ? 0.8 : 0;
            uniforms.reflTime.value = performance.now() * 0.001;
            renderer.render(scene, camera);
        }
    };
})();
