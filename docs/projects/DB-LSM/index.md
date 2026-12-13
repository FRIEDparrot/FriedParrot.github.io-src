---
title: DB-LSM
description: 'Density-Bridged Level-Set Method — a FEniCSx framework for smooth-boundary topology optimization.'
sidebar: false
---

[← All projects](/projects)

# DB-LSM

**Density-Bridged Level-Set Method for smooth-boundary topology optimization** — a FEniCSx framework
that couples the density and level-set fields through a differentiable, volume-constrained mapping,
combining the global search speed of SIMP with the clean, additive-manufacturing-friendly boundaries of
the level-set method.

<p class="db-lsm-badges">
  <a href="https://arxiv.org/abs/2612.07382"><img src="https://img.shields.io/badge/arXiv-2612.07382-b31b1b" alt="arXiv preprint 2612.07382"></a>
  <a href="https://doi.org/10.5281/zenodo.24718198"><img src="https://img.shields.io/badge/DOI-10.5281%2Fzenodo.24718198-blue" alt="Zenodo DOI"></a>
  <a href="https://github.com/FRIEDparrot/DB-LSM/blob/DBLSM-essay-archive/LICENSE"><img src="https://img.shields.io/badge/license-AGPL--3.0-blue" alt="License AGPL-3.0"></a>
  <img src="https://img.shields.io/badge/FEniCSx-0.10-green" alt="FEniCSx 0.10">
  <img src="https://img.shields.io/badge/python-%E2%89%A53.10-yellow" alt="Python 3.10+">
</p>

[API reference](./api/) · [Source on GitHub](https://github.com/FRIEDparrot/DB-LSM) ·
[README tutorial](https://github.com/FRIEDparrot/DB-LSM/blob/DBLSM-essay-archive/README.md)

## What it does

Density-based topology optimization explores the design space aggressively, but produces gray transition
regions and staircase boundaries that need heavy post-processing. The level-set method gives clean,
smooth interfaces, yet it converges slowly, cannot nucleate holes on its own, and reacts strongly to the
initial condition.

DB-LSM bridges the two. Because the density field converges to a sound topology even from a discrete,
level-set-like initialization, it can act as a *carrier* that drives the level-set field. The bridge is a
differentiable, volume-constrained mapping from the normalized level-set function
$\phi \in [-1, 1]$ to a density field:

$$
\mathcal{H}(\phi,\alpha,\beta,\gamma) = \alpha\,\frac{1}{1 + \gamma\, e^{-\beta \phi}},
\qquad \gamma = \frac{\alpha}{V_f} - 1,
\qquad V_f + \delta_m \leq \alpha \leq 1
$$

The scale $\alpha$ is found by bisection every iteration, so the mapped density always satisfies
$\int_D \mathcal{H}\,\mathrm{d}\Omega = V_f\,|D|$ without a penalty term, and the level-set zero
iso-surface stays pinned to the target volume fraction. The steepness $\beta$ is continued from
$\beta_0 \approx 8$ up to $100$–$150$, turning $\mathcal{H}$ into a Heaviside as the run converges.

Because the objective is always evaluated on the *mapped* density, a density-based update and a
Hamilton–Jacobi level-set update differentiate the same objective — which is what lets the framework
switch freely between them mid-optimization.

- **Volume-constrained by construction.** No volume penalty; the mapping is solved for $\alpha$ each
  iteration.
- **Seamless scheme switching.** Density-bridged and Hamilton–Jacobi steps share one objective, and an
  objective-improvement-asymmetry (OIA) test decides when to switch instead of a fixed schedule.
- **Budget-aware results.** The last stage is a boundary-refinement stage, so a run produces a usable,
  smooth geometry at almost any iteration cap.
- **Four methods, one interface.** `DensityLSMOptimProblem` (DB-LSM), `LevelSetOptimProblem` (LSM),
  `ODELSMProblem` (ODE-LSD) and `SIMPOptimProblem` (SIMP) share the same benchmark and output
  conventions, making like-for-like comparisons straightforward.
- **Built for dataset generation.** Clean boundaries, a stable `.npy` best-result format, STL/VTP export
  and a 2D/3D lattice-connection benchmark suite.

## Quick start

DB-LSM is not a pip-installable package: it is a source tree that expects FEniCSx 0.10 and its
neighbours in the environment (typically conda, often under WSL). There is no `setup.py` /
`pyproject.toml`, so `cellgen` is imported straight from the source tree.

```bash
conda create -n dblsm -c conda-forge fenics-dolfinx=0.10 mpich pyvista matplotlib scipy tqdm
conda activate dblsm
conda install -c conda-forge gmsh python-gmsh meshio trimesh scikit-fmm scikit-image seaborn sympy
pip install mesh_to_sdf mmapy pyinstrument

cd /path/to/DB-LSM
export PYTHONPATH=.
python demos/square_2d/square_2d_DBLSM.py
```

The quarter-square benchmark chdirs into its own folder, so each run writes
`*_history.csv` (one row per iteration: objective, volume fractions, $\beta$, stage, metrics) and an
`.xdmf` time series of $\rho$, $\phi$ and the element mask that opens in ParaView.

## How a run is organised

`problem.solve()` builds a `DensityLSMDriver`, which loops
**reinitialize → forward cast → objective → update → scheduler → log**. The adaptive scheduler splits
the iteration budget into three stages:

| Stage | Budget share | Active scheme | What happens |
| --- | --- | --- | --- |
| 1 — `DENSITY` | first 30% | density-bridged | Global exploration at fixed `beta_init`; optional topological-derivative hole nucleation |
| 2 — `HEURISTIC` | next 35% | DB vs. H-J | $\beta$ ramps toward `beta_second`; a trial step of the inactive scheme is compared and OIA decides whether to switch |
| 3 — `LEVEL_SET` | remainder | Hamilton–Jacobi | Boundary refinement at high $\beta$ with Allen–Cahn sharpening; entered permanently |

Plateau detection, $\beta$ continuation and level-set reinitialization run alongside the stage logic,
and early stopping is deliberately off by default so that every budget yields a usable geometry.

The update itself is pluggable through `backend_type`:

| `backend_type` | Solver | Sensitivity transfer | When to use |
| --- | --- | --- | --- |
| `"oc"` | Optimality criteria | element-wise | Cheapest; 2D problems with a reasonable initial hole layout |
| `"mma"` | MMA in density space | element-wise | MMA convergence control, still element transfer |
| `"mma-bridged"` | MMA in level-set space | gradient-based (chain rule) | **Recommended default**; robust, and preserves intrinsic hole nucleation |

## Package layout

| Layer | Packages | Responsibility |
| --- | --- | --- |
| L0 — foundations | `utils`, `materials`, `mechanics`, `interfaces`, `metrics`, `optim`, `sdf` | Mesh measures, Heaviside/Dirac kernels, linear solvers, material model, UFL forms, quality metrics, NumPy optimizers, level-set reinitialization |
| L1 — kernels | `top`, `filters` | The density bridge, velocity extension, Hamilton–Jacobi update, spatial regularization |
| L2 — backends | `backend` | Turn an objective result into a new design field (OC, MMA, MMA-bridged, LSM, ODE-LSM) |
| L3 — orchestration | `schedulers`, `drivers`, `problems` | Stage/$\beta$/plateau logic, the DB-LSM loop and OIA comparison, physics-owning problem classes |
| L4 — setup & output | `benchmarks`, `cells`, `homo`, `io`, `plot`, `postprocessing`, `demos` | Problem initialisation, unit-cell geometry, homogenization, export and visualization |

`demos/` holds one folder per benchmark (cantilever, MBB beam, L-bracket, gripper, lattice connection,
Alcoa bracket, …). Most of those modules only define a class; the runnable `sol_*.py` scripts live in
`archives/` and are executed from the repository root.

## Documentation

- **[API reference](./api/)** — the `cellgen` package reference, generated with Sphinx + `autodoc` from
  the source docstrings, including per-module function signatures and source links.
- **[README tutorial](https://github.com/FRIEDparrot/DB-LSM/blob/DBLSM-essay-archive/README.md)** —
  installation, the full usage tutorial, output file formats, advanced recipes and pitfalls.
- **[Benchmark runners](https://github.com/FRIEDparrot/DB-LSM/tree/DBLSM-essay-archive/archives)** — the
  `sol_*.py` scripts that reproduce the results quoted in the manuscript.

::: info Repository status
This repository is the original implementation kept for the record. Active development moved to a
refactored, currently private codebase scheduled for release in January 2027; issues on this repository
are still answered.
:::

## Citing DB-LSM

The manuscript is under review at *Structural and Multidisciplinary Optimization*:

> Xue, Y., Yang, W., Zhao, Z., and Chen, S. — *A density-bridged level-set framework for
> smooth-boundary topology optimization.*

```bibtex
@article{xueDensityBridgedLevelSet2026,
  title   = {A density-bridged level-set framework for smooth-boundary topology optimization},
  author  = {Xue, Yinwu and Yang, Weizhu and Zhao, Zhenan and Chen, Shikun},
  journal = {Structural and Multidisciplinary Optimization},
  note    = {Under review},
  year    = {2026}
}

@software{parrotDBLSM,
  title        = {{DB-LSM}: Density-Bridged Level-Set Method},
  author       = {Parrot, Fried},
  year         = {2026},
  url          = {https://github.com/FRIEDparrot/DB-LSM},
  doi          = {10.5281/zenodo.24718198},
  version      = {1.0.3},
  license      = {AGPL-3.0-only}
}
```

The archived software has the concept DOI
[10.5281/zenodo.24718198](https://doi.org/10.5281/zenodo.24718198). Released under the
[GNU Affero General Public License v3.0](https://github.com/FRIEDparrot/DB-LSM/blob/DBLSM-essay-archive/LICENSE).

<style scoped>
.db-lsm-badges {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin: 14px 0;
}

.db-lsm-badges a {
  line-height: 0;
}

.db-lsm-badges img {
  display: inline-block;
  margin: 0;
}
</style>
