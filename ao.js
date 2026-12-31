// Ambient occlusion em tela (SSAO): escurece cantos, frestas e o contato entre objetos.
// Roda depois da cena: 1) profundidade, 2) oclusão em meia resolução, 3) desfoque e multiplicação.
const AO = (() => {
    const RADIUS = 2.5;   // alcance da oclusão, em unidades do mundo
    const STRENGTH = 0.8; // intensidade
    let depthTarget, aoTarget, aoMaterial, blendMaterial, quad, quadScene, quadCamera;
    const size = new THREE.Vector2();
    const depthOnly = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });

    const vertexShader = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

    function create() {
        aoMaterial = new THREE.ShaderMaterial({
            uniforms: {
                depthMap: { value: null }, texel: { value: new THREE.Vector2() },
                proj: { value: new THREE.Matrix4() }, strength: { value: STRENGTH }, invProj: { value: new THREE.Matrix4() }
            },
            defines: { RADIUS: RADIUS.toFixed(2), SAMPLES: 12 },
            extensions: { derivatives: true },
            vertexShader,
            fragmentShader: `
                uniform sampler2D depthMap;
                uniform mat4 proj, invProj;
                uniform float strength;
                varying vec2 vUv;
                vec3 viewPos(vec2 uv) {
                    vec4 p = invProj * vec4(uv * 2.0 - 1.0, texture2D(depthMap, uv).r * 2.0 - 1.0, 1.0);
                    return p.xyz / p.w;
                }
                void main() {
                    vec3 p = viewPos(vUv);
                    float dist = -p.z;
                    if (dist > 220.0) { gl_FragColor = vec4(1.0); return; }
                    vec3 n = normalize(cross(dFdx(p), dFdy(p)));
                    // raio projetado na tela, limitado para não pesar perto da câmera
                    float r = min(RADIUS * proj[1][1] * 0.5 / dist, 0.08);
                    float start = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831853;
                    float occlusion = 0.0;
                    for (int i = 0; i < SAMPLES; i++) {
                        float t = (float(i) + 0.5) / float(SAMPLES);
                        float a = start + float(i) * 2.3999632;
                        vec2 offset = vec2(cos(a) * proj[0][0] / proj[1][1], sin(a)) * r * t;
                        vec3 v = viewPos(vUv + offset) - p;
                        float d = length(v);
                        occlusion += max(dot(n, v / max(d, 0.001)) - 0.1, 0.0) * (1.0 - smoothstep(RADIUS * 0.5, RADIUS, d));
                    }
                    float ao = clamp(1.0 - occlusion / float(SAMPLES) * strength * 2.0, 0.25, 1.0);
                    gl_FragColor = vec4(vec3(mix(ao, 1.0, smoothstep(120.0, 220.0, dist))), 1.0);
                }`
        });
        blendMaterial = new THREE.ShaderMaterial({
            uniforms: { aoMap: { value: null }, texel: aoMaterial.uniforms.texel },
            vertexShader,
            fragmentShader: `
                uniform sampler2D aoMap;
                uniform vec2 texel;
                varying vec2 vUv;
                void main() {
                    float sum = 0.0;
                    for (int x = 0; x < 4; x++)
                        for (int y = 0; y < 4; y++)
                            sum += texture2D(aoMap, vUv + (vec2(x, y) - 1.5) * texel).r;
                    gl_FragColor = vec4(vec3(sum / 16.0), 1.0);
                }`,
            blending: THREE.MultiplyBlending, transparent: true, depthTest: false, depthWrite: false
        });
        quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), aoMaterial);
        quad.frustumCulled = false;
        quadScene = new THREE.Scene();
        quadScene.add(quad);
        quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    }

    function resize(width, height) {
        if (depthTarget && depthTarget.width === width && depthTarget.height === height) return;
        if (depthTarget) { depthTarget.dispose(); aoTarget.dispose(); }
        depthTarget = new THREE.WebGLRenderTarget(width, height, {
            minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
            depthTexture: new THREE.DepthTexture(width, height, THREE.UnsignedIntType)
        });
        aoTarget = new THREE.WebGLRenderTarget(width, height);
    }

    return {
        render(renderer, scene, camera, quality) {
            if (quality === 'low') return;
            if (!quad) create();
            renderer.getDrawingBufferSize(size).multiplyScalar(quality === 'high' ? 0.75 : 0.5).floor();
            resize(size.x, size.y);

            // 1) profundidade, sem os objetos transparentes (chamas, partículas)
            const hidden = [];
            scene.traverseVisible(object => {
                const material = object.material;
                if (material && (object.isSprite || object.isPoints || object.isLine ||
                    (material.transparent && !object.userData.water))) hidden.push(object);
            });
            hidden.forEach(object => object.visible = false);
            const shadows = renderer.shadowMap.autoUpdate, background = scene.background;
            renderer.shadowMap.autoUpdate = false;
            scene.background = null;
            scene.overrideMaterial = depthOnly;
            renderer.setRenderTarget(depthTarget);
            renderer.clear();
            renderer.render(scene, camera);
            scene.overrideMaterial = null;
            scene.background = background;
            renderer.shadowMap.autoUpdate = shadows;
            hidden.forEach(object => object.visible = true);

            // 2) oclusão
            aoMaterial.uniforms.depthMap.value = depthTarget.depthTexture;
            aoMaterial.uniforms.texel.value.set(1 / size.x, 1 / size.y);
            aoMaterial.uniforms.proj.value.copy(camera.projectionMatrix);
            aoMaterial.uniforms.invProj.value.copy(camera.projectionMatrixInverse);
            aoMaterial.uniforms.strength.value = STRENGTH * FX.value('ao');
            quad.material = aoMaterial;
            renderer.setRenderTarget(aoTarget);
            renderer.render(quadScene, quadCamera);

            // 3) desfoca e multiplica sobre a imagem pronta
            blendMaterial.uniforms.aoMap.value = aoTarget.texture;
            quad.material = blendMaterial;
            renderer.setRenderTarget(null);
            const autoClear = renderer.autoClear;
            renderer.autoClear = false;
            renderer.render(quadScene, quadCamera);
            renderer.autoClear = autoClear;
        }
    };
})();
