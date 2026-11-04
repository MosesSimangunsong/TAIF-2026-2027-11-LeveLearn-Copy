import numpy as np
import pickle
from sklearn.mixture import GaussianMixture

def generate_simulated_data():
    achievers = np.random.normal(loc=[0.8, 0.1, 0.1, 0.1], scale=0.1, size=(250, 4))
    free_spirits = np.random.normal(loc=[0.1, 0.8, 0.1, 0.1], scale=0.1, size=(250, 4))
    players = np.random.normal(loc=[0.1, 0.1, 0.8, 0.1], scale=0.1, size=(250, 4))
    disruptors = np.random.normal(loc=[0.05, 0.05, 0.05, 0.2], scale=0.05, size=(250, 4))
    
    return np.vstack([achievers, free_spirits, players, disruptors])

print("Melatih model GMM yang lebih stabil...")
X_train = np.clip(generate_simulated_data(), 0, 1)

gmm = GaussianMixture(n_components=4, covariance_type='diag', random_state=42)
gmm.fit(X_train)

with open('gmm_model.pkl', 'wb') as f:
    pickle.dump(gmm, f)
print("Model GMM Stabil Tersimpan!")