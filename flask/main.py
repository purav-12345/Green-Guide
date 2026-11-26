from flask import Flask, jsonify, request
from flask_cors import CORS
import pandas as pd
import numpy as np
import json
from scipy.sparse import csr_matrix
from sklearn.decomposition import NMF
from sklearn.metrics.pairwise import cosine_similarity
import os

app = Flask(__name__)
CORS(app)

# Load data and initialize models
base_user = pd.read_csv('user_embeddings.csv')
with open('interactions.json', 'r') as f:
    interactions = json.load(f)

def read_json_file(file_path):
    try:
        with open(file_path, 'r') as f:
            data = json.load(f)
        return data
    except FileNotFoundError:
        return None
    except json.JSONDecodeError:
        return None

def generate_user_embs(base_user):
    base_user_emb = []
    for index, row in base_user.iterrows():
        row = list(row)
        id = row.pop(0)
        base_user_emb.append((id, row))
    return base_user_emb

def calculate_user_similarity(user_embedding, base_user):
    base_user_emb = generate_user_embs(base_user)
    user_similarities = []
    for user in base_user_emb:
        uid = user[0]
        embedding = np.array(user[1])
        similarity = cosine_similarity(embedding.reshape(1, -1), 
                                    np.array(user_embedding).reshape(1, -1))[0][0]
        user_similarities.append((uid, similarity))
    return user_similarities

def get_important_users(similarities, threshold=0.7):
    return [user for user in similarities if user[1] > threshold]

def generate_interaction_groups(imp_users):
    total_users = len(imp_users)
    view_count = round(total_users * 0.15)
    add_count = round(total_users * 0.25)
    rate_count = round(total_users * 0.6)
    
    view_ids = [imp_users[i][0] for i in range(view_count)]
    add_ids = [imp_users[i][0] for i in range(view_count, view_count + add_count)]
    rate_ids = [imp_users[i][0] for i in range(view_count + add_count, 
                                              view_count + add_count + rate_count)]
    
    return view_ids, add_ids, rate_ids

def get_products_by_interaction(importance_type, required_ids, required_users, 
                              interactions, search):
    product_ids = []
    for user_id in required_ids:
        if user_id in required_users:
            for product_id, details in interactions[search][user_id].items():
                if details['type'] == importance_type:
                    product_ids.append(product_id)
    return product_ids

def process_interaction_data(data):
    product_ids = []
    user_ids = []
    scores = []
    
    for product_name, user_data in data.items():
        users = user_data['users']
        for user_id in users:
            for product_id, product_data in user_data[user_id].items():
                product_ids.append(product_id)
                user_ids.append(user_id)
                scores.append(product_data['score'])
    
    return pd.DataFrame({
        'product_id': product_ids,
        'user_id': user_ids,
        'interaction_score': scores
    })

def get_homepage_recommendations(user_id):
    df = process_interaction_data(interactions)
    df = df.groupby(['user_id', 'product_id'])['interaction_score'].sum().reset_index()
    
    user_map = {user: idx for idx, user in enumerate(df['user_id'].unique())}
    product_map = {product: idx for idx, product in enumerate(df['product_id'].unique())}
    
    df['user_idx'] = df['user_id'].map(user_map)
    df['product_idx'] = df['product_id'].map(product_map)
    
    interaction_matrix = csr_matrix(
        (df['interaction_score'], (df['user_idx'], df['product_idx'])),
        shape=(len(user_map), len(product_map))
    )
    
    model = NMF(n_components=20, init='random', random_state=42, max_iter=500)
    user_features = model.fit_transform(interaction_matrix)
    product_features = model.components_
    
    if user_id not in user_map:
        return []
    
    user_idx = user_map[user_id]
    predicted_scores = np.dot(user_features[user_idx], product_features)
    top_indices = np.argsort(predicted_scores)[::-1][:10]
    
    reverse_product_map = {idx: product for product, idx in product_map.items()}
    return [reverse_product_map[idx] for idx in top_indices]

# API Routes
@app.route('/api/recommendations/<user_id>', methods=['GET'])
def get_recommendations(user_id):
    try:
        recommendations = get_homepage_recommendations(user_id)
        return jsonify({
            'status': 'success',
            'recommendations': recommendations
        })
    except Exception as e:
        return jsonify({
            'status': 'error',
            'message': str(e)
        }), 500

@app.route('/api/interaction', methods=['POST'])
def record_interaction():
    try:
        data = request.get_json()
        user_id = data['user_id']
        product_id = data['product_id']
        interaction_type = data['type']
        search_term = data['search_term']
        
        score_interaction = {
            'view': 1,
            'add': 2,
            'rate': 3
        }
        
        if search_term not in interactions:
            interactions[search_term] = {'users': []}
            
        if user_id not in interactions[search_term]['users']:
            interactions[search_term]['users'].append(user_id)
            
        if user_id not in interactions[search_term]:
            interactions[search_term][user_id] = {}
            
        if product_id not in interactions[search_term][user_id]:
            interactions[search_term][user_id][product_id] = {
                'type': interaction_type,
                'freq': 1,
                'sum': score_interaction[interaction_type]
            }
        else:
            interactions[search_term][user_id][product_id]['type'] = interaction_type
            interactions[search_term][user_id][product_id]['freq'] += 1
            interactions[search_term][user_id][product_id]['sum'] += score_interaction[interaction_type]
            
        interactions[search_term][user_id][product_id]['score'] = (
            np.log(1 + interactions[search_term][user_id][product_id]['sum']) / 
            np.log(1 + 250)
        )
        
        # Save updated interactions
        with open('interactions.json', 'w') as f:
            json.dump(interactions, f, indent=4)
            
        return jsonify({
            'status': 'success',
            'message': 'Interaction recorded successfully'
        })
    except Exception as e:
        return jsonify({
            'status': 'error',
            'message': str(e)
        }), 500

if __name__ == '__main__':
    app.run(debug=True, port=4000)