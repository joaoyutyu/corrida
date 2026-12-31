// Céu HDR: brilhos acima de 1.0 (sol, estrelas) na tela e no mapa de ambiente que ilumina os reflexos.
const Sky = (() => {
    const done = new WeakMap(); // pista -> mapa de ambiente
    const skies = [];

    // nuvens por pista: cor e cobertura (número menor = mais nuvens)
    const CLOUDS = {
        canyon: [0xfff4e6, 0.52], coast: [0xffffff, 0.48],
        nebula: [0x8b4fd1, 0.55], nightmare: [0x4a2233, 0.42]
    };

    function material(map, sunDir, sunColor, haze, id, screen) {
        const [cloudColor, cover] = CLOUDS[id] || CLOUDS.canyon;
        return new THREE.ShaderMaterial({
            uniforms: {
                map: { value: map }, sunDir: { value: sunDir }, sunColor: { value: sunColor },
                screen: { value: screen ? 1 : 0 },
                time: { value: 0 }, haze: { value: haze },
                cloudColor: { value: new THREE.Color(cloudColor) }, cover: { value: cover }
            },
            side: THREE.BackSide, fog: false,
            vertexShader: `
                varying vec2 vUv;
                varying vec3 vDir;
                void main() {
                    vUv = uv;
                    vDir = position;
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                }`,
            fragmentShader: `
                uniform sampler2D map;
                uniform vec3 sunDir, sunColor;
                uniform float screen, time, cover;
                uniform vec3 cloudColor, haze;
                varying vec2 vUv;
                varying vec3 vDir;
                float hash(vec2 p) {
                    vec3 q = fract(vec3(p.xyx) * 0.1031);
                    q += dot(q, q.yzx + 33.33);
                    return fract((q.x + q.y) * q.z);
                }
                float noise(vec2 p) {
                    vec2 i = floor(p), f = fract(p);
                    f = f * f * (3.0 - 2.0 * f);
                    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
                               mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
                }
                float clouds(vec2 p) {
                    float sum = 0.0, amp = 0.5;
                    for (int i = 0; i < 5; i++) {
                        sum += noise(p) * amp;
                        p *= 2.03;
                        amp *= 0.5;
                    }
                    return sum;
                }
                void main() {
                    vec3 c = texture2D(map, vUv).rgb;
                    // expande as partes claras do céu para além de 1.0
                    c *= 1.0 + 1.5 * pow(max(c.r, max(c.g, c.b)), 6.0);
                    vec3 d = normalize(vDir);
                    vec2 p = d.xz / (max(d.y, 0.0) + 0.18) * 1.8 + vec2(time * 0.012, time * 0.004);
                    float n = clouds(p);
                    float cloud = smoothstep(cover, cover + 0.22, n) * smoothstep(0.02, 0.2, d.y);
                    // miolo mais sombreado que as bordas
                    c = mix(c, cloudColor * (1.15 - 0.45 * smoothstep(cover, 0.85, n)), cloud * 0.92);
                    // sol: disco muito forte + halo suave
                    float s = max(dot(d, sunDir), 0.0);
                    c += sunColor * (smoothstep(0.9990, 0.9995, s) * 20.0 + pow(s, 250.0) * 1.2 + pow(s, 12.0) * 0.25) * (1.0 - cloud * 0.85);
                    // névoa no horizonte, na mesma cor do fog
                    c = mix(c, haze, 1.0 - smoothstep(0.0, 0.2, d.y));
                    // na tela, comprime os brilhos para não estourar; o ambiente mantém o HDR
                    vec3 soft = min(c, 0.8) + 0.2 * (1.0 - exp(-max(c - 0.8, 0.0) / 0.6));
                    gl_FragColor = vec4(mix(c, soft, screen), 1.0);
                    #include <encodings_fragment>
                }`
        });
    }

    function build(renderer, trackGroup, haze, id) {
        let dome = null, sun = null;
        trackGroup.traverse(object => {
            const m = object.material;
            if (!object.isMesh || !m.isMeshBasicMaterial || m.fog !== false) return;
            if (object.geometry.type === 'SphereGeometry' && m.side === THREE.BackSide) dome = object;
            else if (object.geometry.type === 'CircleGeometry' && !m.map) sun = object;
        });
        if (!dome) return null;

        const day = id === 'canyon' || id === 'coast';
        const sunDir = sun ? sun.position.clone().normalize() : new THREE.Vector3(0, 1, 0);
        const sunColor = new THREE.Color(day ? 0xffe2a8 : 0x000000);
        const map = dome.material.map;
        if (sun && day) sun.visible = false; // o sol chapado dá lugar ao sol HDR
        const sky = material(map, sunDir, sunColor, haze, id, true);
        dome.material = sky;
        skies.push({ sky, cover: sky.uniforms.cover.value });
        dome.onBeforeRender = () => sky.uniforms.time.value = performance.now() * 0.001;

        const room = new THREE.Scene();
        room.add(new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), material(map, sunDir, sunColor, haze, id, false)));
        const generator = new THREE.PMREMGenerator(renderer);
        const texture = generator.fromScene(room).texture;
        generator.dispose();
        return texture;
    }

    return {
        setClouds(value) { skies.forEach(s => s.sky.uniforms.cover.value = value > 0 ? s.cover - (value - 1) * 0.15 : 2); },
        apply(renderer, scene, trackGroup, id) {
            if (!done.has(trackGroup)) done.set(trackGroup, build(renderer, trackGroup, scene.fog.color, id));
            if (done.get(trackGroup)) scene.environment = done.get(trackGroup);
        }
    };
})();
