// Independent two-contact islands. The caller supplies the symmetric
// positive-definite effective mass matrix J M^-1 J^T (including angular
// response), the two approach velocities, and the world normals.
struct Pair { matrix: vec4f, rhs: vec4f, n0: vec4f, n1: vec4f }
struct Control { count: u32, iterations: u32, mode: u32, pad: u32 }
@group(0) @binding(0) var<uniform> cfg: Control;
@group(0) @binding(1) var<storage, read_write> pairs: array<Pair>;
@group(0) @binding(2) var<storage, read_write> solution: array<vec4f>;
@group(0) @binding(3) var<storage, read_write> gradient: array<f32>;
@group(0) @binding(4) var<storage, read_write> prediction: array<f32>;

fn response(a: vec3f, p: vec2f) -> vec2f {
    return a.xy*p + a.z*p.yx;
}

fn residual(a: vec3f, rhs: vec2f, p: vec2f) -> vec2f {
    return min(p, (rhs+response(a,p))/a.xy);
}

// Strong conventional control. Enumerate the four possible active sets.
fn direct(a: vec3f, rhs: vec2f) -> vec2f {
    let free = -rhs/a.xy;
    if (all(rhs >= vec2f(0))) { return vec2f(0); }
    if (free.x >= 0.0 && rhs.y+a.z*free.x >= 0.0) { return vec2f(free.x,0); }
    if (free.y >= 0.0 && rhs.x+a.z*free.y >= 0.0) { return vec2f(0,free.y); }
    return max(vec2f(0),(a.z*rhs.yx-a.yx*rhs)/(a.x*a.y-a.z*a.z));
}

@compute @workgroup_size(64)
fn solve(@builtin(global_invocation_id) id: vec3u) {
    let i = id.x;
    if (i >= cfg.count) { return; }
    let row = pairs[i];
    let a = row.matrix.xyz;
    let b = row.rhs.xy;
    var p = vec2f(0);
    if (cfg.mode == 0u) {
        p = direct(a,b);
    } else {
        for (var j = 0u; j < cfg.iterations; j++) {
            p.x = max(0.0, -(b.x+a.z*p.y)/a.x);
            p.y = max(0.0, -(b.y+a.z*p.x)/a.y);
        }
    }
    let r = residual(a,b,p);
    solution[i] = vec4f(p,dot(r,r),0);
    if (cfg.mode == 2u) {
        for (var j = 0u; j < 3u; j++) {
            gradient[6u*i+j] = r.x*row.n0[j];
            gradient[6u*i+3u+j] = r.y*row.n1[j];
        }
    }
}

@compute @workgroup_size(64)
fn refine(@builtin(global_invocation_id) id: vec3u) {
    let i = id.x;
    if (i >= cfg.count) { return; }
    let row = pairs[i];
    let a = row.matrix.xyz;
    let b = row.rhs.xy;
    let prior = solution[i];
    var d = vec2f(0);
    for (var j = 0u; j < 3u; j++) {
        d.x += row.n0[j]*prediction[6u*i+j];
        d.y += row.n1[j]*prediction[6u*i+3u+j];
    }
    d = max(-prior.xy,d);
    let slope = dot(d,b+response(a,prior.xy));
    let curvature = dot(d,response(a,d));
    if (slope < 0 && curvature > 0) {
        let p = max(vec2f(0),prior.xy+min(1.0,-slope/curvature)*d);
        let r = residual(a,b,p);
        if (dot(r,r) < prior.z) {
            solution[i] = vec4f(p,dot(r,r),1);
        }
    }
}
