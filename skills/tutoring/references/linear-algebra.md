# Domain map: linear algebra

Part of the `tutoring` skill. Two audiences: course learners (exam computations and proofs) and ML-bound learners (geometry, least squares, eigen/SVD, matrix calculus). Diagnose which one first; the path differs after node 6. Use `math-reasoning` for every computation shown and `explaining-visually` for geometric pictures (an HTML artifact with a draggable vector beats any paragraph on what a matrix does).

## Prerequisite graph

```mermaid
graph TD
  V[Vectors: addition, scaling, dot product, norm] --> LC[Linear combinations, span]
  LC --> LS[Linear systems, Gaussian elimination, RREF]
  V --> MT[Matrices as linear maps; matrix-vector product]
  MT --> MM[Matrix multiplication = composition]
  LS --> LI[Linear independence, basis, dimension]
  LI --> SUB[Subspaces: column space, null space, rank-nullity]
  MM --> INV[Inverse, determinant]
  SUB --> INV
  V --> ORTH[Orthogonality, projections]
  ORTH --> GS[Gram-Schmidt, QR]
  ORTH --> LSQ[Least squares, normal equations]
  SUB --> LSQ
  INV --> EIG[Eigenvalues and eigenvectors]
  EIG --> DIAG[Diagonalization; symmetric matrices, spectral theorem]
  DIAG --> SVD[Singular value decomposition]
  LSQ --> SVD
  SVD --> PCA[PCA, low-rank approximation]
  DIAG --> PD[Positive definite matrices, quadratic forms]
  PD --> MC[Matrix calculus: gradients, Hessians]
```

Course path: V -> LC -> LS -> MT -> MM -> LI -> SUB -> INV -> EIG -> DIAG -> ORTH -> GS -> LSQ, with abstract vector spaces where the syllabus requires. ML path: V -> MT -> MM -> LC -> LI -> SUB -> ORTH -> LSQ -> EIG -> DIAG -> PD -> SVD -> PCA -> MC.

## Core concepts and the one-sentence version

| Concept | One sentence |
|---|---|
| Matrix | A linear map: its columns are where the basis vectors land. |
| A x | A linear combination of A's columns with weights from x. |
| A B | Do B first, then A. Not commutative. |
| Span | Every vector reachable by linear combinations. |
| Linear independence | No vector in the set is a combination of the others; the only combination giving zero is the trivial one. |
| Rank | Dimension of the column space = number of pivots. |
| Null space | All x with A x = 0: the directions A crushes. |
| Rank-nullity | For an m x n matrix, rank + nullity = n. |
| Determinant | Signed volume scaling factor; zero exactly when A squashes space to lower dimension (not invertible). |
| Eigenvector | A direction A only stretches: A v = lambda v, v nonzero. |
| Spectral theorem | A real symmetric matrix has real eigenvalues and an orthonormal eigenbasis. |
| Projection | The closest point in a subspace; the error is orthogonal to the subspace. |
| Least squares | Solve the closest consistent system: X^T X beta = X^T y. |
| SVD | Every matrix = rotate, scale along axes, rotate: A = U Sigma V^T. |

## Classic pitfalls

| Pitfall | Contrast case |
|---|---|
| AB = BA | Rotation then reflection vs reflection then rotation give different results; compute a 2x2 example. |
| (AB)^-1 = A^-1 B^-1 | It is B^-1 A^-1 (socks and shoes). Same for transpose. |
| det(A + B) = det A + det B | False; det is multiplicative: det(AB) = det A det B. |
| "Eigenvalues of A + B are sums of eigenvalues" | False in general (true if they share an eigenbasis). |
| Row operations preserve the column space | They preserve the row space and null space, not the column space; take pivot columns from the original A. |
| Every square matrix is diagonalizable | [[1,1],[0,1]] is not (one eigenvector direction). |
| Rank from counting nonzero rows before reducing | Reduce first. |
| Orthogonal vs orthonormal; orthogonal matrix with non-unit columns | Orthogonal matrix means orthonormal columns, Q^T Q = I. |
| Solving least squares with an explicit inverse in code | Use `lstsq`/QR; X^T X squares the condition number. |
| Row vs column vector conventions in ML code | State the convention: here x is a column, data matrix rows are samples. |

## Practice problem types

1. Compute: products, RREF, inverse, determinant, eigenpairs (2x2 and 3x3 by hand).
2. Decide: independent? spans R^n? invertible? diagonalizable? (each with justification).
3. Find bases for column space and null space; verify rank-nullity.
4. Geometry: what does this matrix do to the unit square? Find the matrix of a rotation/projection/reflection.
5. Projections and least squares fits; interpret residuals.
6. Proofs: "if A is invertible then ...", "eigenvectors for distinct eigenvalues are independent".
7. ML-flavored: PCA by SVD on a small dataset; gradient of x^T A x; condition numbers.

## Worked examples (verified)

- A = [[2, 1], [1, 2]]: det = 3; eigenvalues 1 and 3 with eigenvectors (1, -1) and (1, 1). Geometric reading: stretches by 3 along the diagonal, leaves the anti-diagonal unchanged.
- B = [[1, 2, 3], [2, 4, 6], [1, 0, 1]]: RREF [[1, 0, 1], [0, 1, 1], [0, 0, 0]], rank 2, null space spanned by (-1, -1, 1). Rank-nullity: 2 + 1 = 3.
- Least squares line through (0, 1), (1, 3), (2, 2), (3, 5): intercept 1.1, slope 1.1.

```python
import numpy as np
import sympy as sp

A = np.array([[2.0, 1.0], [1.0, 2.0]])
w, V = np.linalg.eigh(A)  # symmetric -> eigh: real eigenvalues, orthonormal eigenvectors
assert np.allclose(w, [1, 3]) and np.isclose(np.linalg.det(A), 3)
assert np.allclose(A @ V, V * w)  # A v = lambda v, column by column

B = sp.Matrix([[1, 2, 3], [2, 4, 6], [1, 0, 1]])
rref, pivots = B.rref()
assert rref == sp.Matrix([[1, 0, 1], [0, 1, 1], [0, 0, 0]]) and pivots == (0, 1)
assert B.nullspace() == [sp.Matrix([-1, -1, 1])] and B.rank() + len(B.nullspace()) == 3

x, y = np.array([0, 1, 2, 3.0]), np.array([1, 3, 2, 5.0])
X = np.column_stack([np.ones_like(x), x])
beta, *_ = np.linalg.lstsq(X, y, rcond=None)
assert np.allclose(beta, [1.1, 1.1])
assert np.allclose(X.T @ (y - X @ beta), 0)  # residual is orthogonal to the column space
print("linear algebra checks OK")
```

## Visuals that teach

- Transform the unit square/grid by a 2x2 matrix (HTML artifact with sliders for the four entries): determinant as area, eigenvectors as lines that stay put.
- Projection of a vector onto a line with the orthogonal residual drawn.
- Scatter + principal axes for PCA.

## Resources

- Strang, *Introduction to Linear Algebra* (6th ed., Wellesley-Cambridge, 2023) and MIT OCW 18.06 lectures.
- 3Blue1Brown, *Essence of Linear Algebra* (video series): geometric intuition first.
- Axler, *Linear Algebra Done Right* (4th ed., Springer, 2024, open access): proof-oriented, determinant-late.
- Deisenroth, Faisal and Ong, *Mathematics for Machine Learning* (Cambridge, 2020; free PDF from the authors): the ML path.
