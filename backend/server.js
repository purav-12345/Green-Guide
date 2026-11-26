//server.js
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const Product = require('./models/Product');
const bodyParser = require('body-parser');
const User = require('./models/User');
const Cart = require('./models/Cart');
const dotenv = require('dotenv');
const { GoogleGenerativeAI } = require("@google/generative-ai");
const app = express();
const PORT = 5000;
const fs = require('fs');
const csv = require('csv-parser');


// Middleware
app.use(cors());
app.use(bodyParser.json());

require('dotenv').config();

// Connect to MongoDB
mongoose.connect('')
.then(() => console.log('Connected to MongoDB'))
.catch((error) => console.error('MongoDB connection error:', error));

const apiKey = process.env.GEMINI_API_KEY;
const genAI = new GoogleGenerativeAI(apiKey);

// Configuration for the generative model
const model = genAI.getGenerativeModel({
  model: "gemini-1.5-flash", // Specify the model you want to use
});

const generationConfig = {
  temperature: 1,
  topP: 0.95,
  topK: 40,
  maxOutputTokens: 8192,
  responseMimeType: "text/plain",
};

// API Routes
app.get('/api/products', async (req, res) => {
  try {
    const products = await Product.find({});
    res.json(products);
  } catch (error) {
    console.error('Error fetching products:', error);
    res.status(500).json({ message: 'Error fetching products', error: error.message });
  }
});

app.post('/api/products', async (req, res) => {
  try {
    const newProduct = new Product(req.body);
    await newProduct.save();
    res.status(201).json(newProduct);
  } catch (error) {
    console.error('Error adding product:', error);
    res.status(500).json({ message: 'Error adding product', error: error.message });
  }
});

app.get('/api/products/:product_id', async (req, res) => {
  try {
    const product = await Product.findOne({ product_id: req.params.product_id });
    if (!product) {
      return res.status(404).json({ message: 'Product not found' });
    }
    res.json(product);
  } catch (error) {
    console.error('Error fetching product details:', error);
    res.status(500).json({ message: 'Error fetching product details', error: error.message });
  }
});

app.post('/api/signup', async (req, res) => {
  const formData = req.body;

  // Generate a mock embedding (replace with actual logic if needed)
  const mockEmbedding = new Array(10).fill(0).map(() => Math.random() * 2 - 1); // Random values between -1 and 1

  // Create a new User document with form data and embedding
  const newUser = new User({
    name: formData.name,
    email: formData.email,
    password: formData.password, // Ensure passwords are hashed before storing in production
    preferences: {
      rawMaterial: formData.rawMaterial,
      manufacturing: formData.manufacturing,
      transportation: formData.transportation,
      usage: formData.usage,
      disposal: formData.disposal,
    },
    carbonFootprint: formData.carbonFootprint,
    waterFootprint: formData.waterFootprint,
    categories: formData.categories,
    embedding: mockEmbedding, // Store the embedding
    eco_score: 0, // Initialize the eco_score to 0
    cart: null, // Initialize the cart as an empty array
    createdAt: new Date(), // Timestamp for user creation
  });

  try {
    await newUser.save();
    res.status(200).json({ message: 'User signed up successfully' });
  } catch (error) {
    console.error('Error saving user data:', error);
    res.status(500).json({ error: 'There was an error saving the user data' });
  }
});


app.post('/api/submit', async (req, res) => {
    const formData = req.body;
  
    // Generate a mock embedding here (replace with actual model generation code)
    const mockEmbedding = new Array(10).fill(0).map(() => Math.random() * 2 - 1); // Random values between -1 and 1

    // Create new User document with form data and the generated embedding
    const newUser = new User({
      name: formData.name,
      email: formData.email,
      rawMaterial: formData.rawMaterial,
      manufacturing: formData.manufacturing,
      transportation: formData.transportation,
      usage: formData.usage,
      disposal: formData.disposal,
      carbonFootprint: formData.carbonFootprint,
      waterFootprint: formData.waterFootprint,
      categories: formData.categories,
      embedding: mockEmbedding, // Store the embedding
      eco_score: 0, // Initialize the eco_score to 0
      cart: [], // Initialize the cart to an empty array
    });
  
    try {
      await newUser.save();
      res.status(200).json({ message: 'Data submitted successfully' });
    } catch (error) {
      console.error('Error saving user data:', error);
      res.status(500).json({ error: 'There was an error saving your data' });
    }
  });

  app.get('/api/user-profile/:fullName', async (req, res) => {
    try {
      const fullName = req.params.fullName;
      const user = await User.findOne({ name: fullName });

      if (!user) {
        return res.status(404).json({ message: 'User not found' });
      }
  
      res.json(user);
    } catch (error) {
      console.error('Error fetching user profile:', error);
      res.status(500).json({ message: 'Error fetching user profile', error: error.message });
    }
  });

  app.put('/api/user/:userId/eco-score', (req, res) => {
    const { userId } = req.params;
    const { eco_score } = req.body;
  
    User.findByIdAndUpdate(userId, { eco_score }, { new: true })
      .then(user => {
        res.status(200).json(user);
      })
      .catch(err => {
        res.status(400).json({ error: err.message });
      });
  });
  

  app.get('/api/user/cart/:userId', async (req, res) => {
    try {
      const user = await User.findById(req.params.userId);
    
      if (!user) {
        return res.status(404).json({ message: 'User not found' });
      }
    
      const userCart = await Cart.findOne({ user: user._id });
    
      if (!userCart) {
        return res.status(404).json({ message: 'Cart not found' });
      }
    
      res.json(userCart);
    } catch (error) {
      console.error('Error fetching user cart:', error);
      res.status(500).json({ message: 'Error fetching user cart', error: error.message });
    }
  });

  app.get('/api/cart/:cartId', async (req, res) => {
    try {
      const cart = await Cart.findById(req.params.cartId);
    
      if (!cart) {
        return res.status(404).json({ message: 'cart not found' });
      }
    
      res.json(cart);
    } catch (error) {
      console.error('Error fetching user cart:', error);
      res.status(500).json({ message: 'Error fetching user cart', error: error.message });
    }
  });

  app.post('/api/user/cart/:fullName', async (req, res) => {
    try {
      const user = await User.findOne({ name: req.params.fullName });
    
      if (!user) {
        return res.status(404).json({ message: 'User not found' });
      }

      const { product } = req.body;  // Extract the product from the body
  
      // Find the user's cart by their fullName or user ID
      let userCart = await Cart.findOne({ user: user._id });
  
      if (!userCart) {
        // If the user doesn't have a cart, create one
        userCart = new Cart({
          user: user._id,
          items: [
            {
              product_id: product.product_id,
              product_name: product.product_name,
              price: product.price,
              brand_name: product.brand_name,
              category: product.category,
              water_footprint: product.water_footprint,
              carbon_footprint: product.carbon_footprint,
              total_impact_score: product.total_impact_score,
              disposal_score: product.disposal_score,
              usage_score: product.usage_score,
              transportation_score: product.transportation_score,
              manufacturing_score: product.manufacturing_score,
              raw_materials_score: product.raw_materials_score,
              raw_materials: product.raw_materials,
              quantity: 1, // Set default quantity
            },
          ],
        });
      } else {
        // If the user already has a cart, check if the product is already in their cart
        const existingItem = userCart.items.find(item => item.product_id === product.product_id);
  
        if (existingItem) {
          // If the product is already in the cart, just update the quantity
          existingItem.quantity += 1;  // Increment quantity
        } else {
          // Otherwise, add the product as a new item in the cart
          userCart.items.push({
            product_id: product.product_id,
            product_name: product.product_name,
            price: product.price,
            brand_name: product.brand_name,
            category: product.category,
            water_footprint: product.water_footprint,
            carbon_footprint: product.carbon_footprint,
            total_impact_score: product.total_impact_score,
            disposal_score: product.disposal_score,
            usage_score: product.usage_score,
            transportation_score: product.transportation_score,
            manufacturing_score: product.manufacturing_score,
            raw_materials_score: product.raw_materials_score,
            raw_materials: product.raw_materials,
            quantity: 1,  // Initial quantity
          });
        }
      }
  
      // Save the user's cart with the new or updated item
      await userCart.save();

      await User.findByIdAndUpdate(user._id, { cart: userCart._id });
  
      res.status(200).json(userCart);
    } catch (error) {
      console.error('Error adding product to cart:', error);
      res.status(500).json({ message: 'Error adding product to cart', error: error.message });
    }
  });

  // Get user dashboard data
app.get('/api/dashboard/:userId', async (req, res) => {
    try {
      const user = await User.findById(req.params.userId).populate('cart');
      if (!user) {
        return res.status(404).json({ message: 'User not found' });
      }
  
      // Calculate total impact from cart items
      const cartImpact = user.cart ? user.cart.items.reduce((acc, item) => {
        return {
          waterFootprint: acc.waterFootprint + (item.water_footprint * item.quantity),
          carbonFootprint: acc.carbonFootprint + (item.carbon_footprint * item.quantity),
          totalImpact: acc.totalImpact + (item.total_impact_score * item.quantity)
        };
      }, { waterFootprint: 0, carbonFootprint: 0, totalImpact: 0 }) : null;
  
      // Calculate category performance
      const categoryPerformance = user.cart ? Object.entries(
        user.cart.items.reduce((acc, item) => {
          if (!acc[item.category]) {
            acc[item.category] = { eco: 0, total: 0 };
          }
          acc[item.category].eco += item.total_impact_score * item.quantity;
          acc[item.category].total += 50; // Assuming 50 is the max score per item
          return acc;
        }, {})
      ).map(([name, scores]) => ({ name, ...scores })) : [];
  
      res.json({
        userData: {
          name: user.name,
          ecoScore: user.eco_score,
          cartImpact,
          categoryPerformance,
          cartItems: user.cart ? user.cart.items : []
        }
      });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  });
  
  // Get leaderboard data
  app.get('/api/leaderboard', async (req, res) => {
    try {
      const topUsers = await User.find({})
        .sort({ eco_score: -1 })
        .limit(5)
        .select('name eco_score');
      
      res.json(topUsers);
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  });
  
  // Get user cart analysis
  app.get('/api/cart/:userId', async (req, res) => {
    try {
      const cart = await Cart.findOne({ user: req.params.userId });
      if (!cart) {
        return res.status(404).json({ message: 'Cart not found' });
      }
  
      const analysis = {
        totalItems: cart.items.reduce((acc, item) => acc + item.quantity, 0),
        items: cart.items.map(item => ({
          name: item.product_name,
          quantity: item.quantity,
          scores: {
            rawMaterials: item.raw_materials_score,
            manufacturing: item.manufacturing_score,
            transportation: item.transportation_score,
            usage: item.usage_score,
            disposal: item.disposal_score
          }
        }))
      };
  
      res.json(analysis);
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  });

  // Function to parse CSV and save to MongoDB
  const parseNumber = (value) => {
    const parsedValue = parseFloat(value);
    return isNaN(parsedValue) ? 0 : parsedValue;  // Use 0 or any default value if NaN
  };
  
  // Function to parse CSV and save to MongoDB
  const importCSVToMongo = async () => {
    const products = [];
  
    // Read and parse the CSV file
    fs.createReadStream('products_data_final.csv')
      .pipe(csv())
      .on('data', (data) => {
        products.push({
          product_id: data.Product_ID,
          product_name: data.Product_Name,
          raw_materials: data.Raw_Materials,
          raw_materials_score: parseNumber(data.Raw_Materials_Score),
          manufacturing_score: parseNumber(data.Manufacturing_Score),
          transportation_score: parseNumber(data.Transportation_Score),
          usage_score: parseNumber(data.Usage_Score),
          disposal_score: parseNumber(data.Disposal_Score),
          total_impact_score: parseNumber(data.Total_Impact_Score),
          carbon_footprint: parseNumber(data.Carbon_Footprint_kg),
          water_footprint: parseNumber(data.Water_Footprint_L),
          category: data.Category,
          brand_name: data.Brand_Name,
          price: parseNumber(data.Price),
          views: parseInt(data.Views) || 0  // Default to 0 if parsing fails
        });
      })
      .on('end', async () => {
        try {
          await Product.insertMany(products);
          console.log('Data imported successfully');
          mongoose.connection.close();
        } catch (error) {
          console.error('Error inserting data:', error);
        }
      });
  };
  app.delete('/api/products/delete-zero-carbon', async (req, res) => {
    try {
      const result = await Product.deleteMany({ });
      res.status(200).json({
        message: `${result.deletedCount} products with carbon_footprint 0 deleted successfully`
      });
    } catch (error) {
      res.status(500).json({
        message: 'Error deleting products',
        error: error.message
      });
    }
  });
  // Run the import function
  app.post("/chat", async (req, res) => {
    try {
      const { message } = req.body;  // Get message from the client
  
      if (!message) {
        return res.status(400).json({ error: "Message is required." });
      }
  
      // Start a chat session with the Gemini model
      const chatSession = model.startChat({
        generationConfig,
        history: [
          {
            role: "user",
            parts: [
              {text: "General Description of the Data\nInput Features:\n\"The dataset contains several parameters that represent the environmental impact of a product throughout its lifecycle. These parameters include the carbon footprint, water footprint, and various scores related to manufacturing, disposal, and transportation.\"\nTarget Variables:\n\"The target variable to be predicted includes environmental scores or footprints such as carbon footprint (in tons of CO2), water footprint (in liters), or a combination of these factors.\"\nSpecific Task Prompts\n1. Predicting Carbon Footprint\n\"Given data on manufacturing score, disposal score, transportation score, and other relevant environmental parameters, predict the carbon footprint (in tons of CO2).\"\n\"How do manufacturing practices and transportation influence the carbon footprint of a product?\"\n2. Predicting Water Footprint\n\"Given the scores for manufacturing, disposal, and transportation, predict the water footprint of the product (in liters).\"\n\"What factors contribute the most to the water footprint during product lifecycle stages such as manufacturing, use, and disposal?\"\n3. Environmental Impact Score Prediction\n\"Develop a predictive model that can combine carbon footprint, water footprint, and other environmental scores (e.g., manufacturing, disposal, transportation) into a comprehensive environmental impact score.\"\n\"What features most strongly influence the overall environmental impact score of a product?\"\nFeature Interactions and Importance\nFeature Interactions\n\n\"Describe how the interaction between the transportation score and manufacturing score affects the overall environmental footprint (carbon or water).\"\n\"Identify which factors—such as transportation distance, production methods, or disposal methods—are the strongest contributors to high carbon and water footprints.\"\nData Preprocessing:\n\n\"Given a dataset with missing values in the water footprint or manufacturing scores, how would you preprocess the data to handle missing values for accurate predictions?\"\n\"Identify the most important features for predicting carbon and water footprints using feature importance techniques.\"\nData Exploration and Insights\nExploratory Data Analysis (EDA)\n\n\"Create visualizations that show the relationship between the carbon footprint and different environmental parameters such as manufacturing score, transportation score, and disposal score.\"\n\"Analyze the correlation between the water footprint and other lifecycle stage scores in the dataset (e.g., manufacturing, disposal).\"\nOutliers & Anomalies\n\n\"Identify and explain any outliers in the dataset that may skew predictions of environmental footprints.\"\n\"What anomalies in manufacturing practices (e.g., high waste or low efficiency) significantly affect carbon or water footprints?\"\nModel Evaluation and Improvement\nModel Evaluation\n\n\"Evaluate the performance of your prediction model using appropriate regression metrics such as RMSE, MAE, and R² for predicting carbon and water footprints.\"\n\"Which model(s) (e.g., linear regression, decision trees, random forests, etc.) perform best in predicting carbon and water footprints based on the given dataset?\"\nFeature Engineering\n\n\"Generate new features that could improve the model's prediction accuracy of carbon and water footprints. For instance, how could you combine manufacturing score and transportation score into a new feature that better explains environmental impact?\"\nAdvanced Analysis and Insights\nScenario Simulation\n\"Simulate different product lifecycle scenarios (e.g., high manufacturing score, low transportation score) and predict the resulting carbon and water footprints.\"\n\"What impact does changing the manufacturing method from a high-emission process to a low-emission one have on the overall environmental footprint?\"\nSustainability Analysis\n\"Based on the dataset, suggest strategies for companies to reduce their environmental impact (e.g., carbon or water footprint) by improving transportation, manufacturing, or disposal methods.\"\n\"How can manufacturing and disposal process optimization reduce water and carbon footprints in the production lifecycle?\"\nData and Model Interpretability\nModel Explainability\n\"Using techniques like SHAP or LIME, explain the most important features that influence the prediction of carbon or water footprint.\"\n\"How can the model explain the weight of transportation and disposal in determining overall environmental impact?\""},
            ],
          },
          {
            role: "model",
            parts: [
              {text: "## Analyzing Environmental Impact Data: A Comprehensive Guide\n\nThis document outlines a framework for analyzing environmental impact data using machine learning techniques. We'll cover data preprocessing, feature engineering, model selection, and evaluation, as well as advanced analysis and insights. \n\n**Data Description:**\n\n* **Input Features:** \n    * Manufacturing Score:  Reflects the environmental impact of the production process.\n    * Disposal Score:  Indicates the environmental impact of waste management.\n    * Transportation Score:  Quantifies the environmental impact of product transportation.\n    * Other environmental parameters:  Potentially include energy consumption, material use, etc.\n* **Target Variables:**\n    * Carbon Footprint: Measured in tons of CO2.\n    * Water Footprint: Measured in liters.\n    * Environmental Impact Score: A combined score representing the overall environmental impact.\n\n**Task Prompts:**\n\n1. **Predicting Carbon Footprint:**\n    * **Model:** Linear Regression, Decision Trees, Random Forests.\n    * **Feature Interactions:**\n        * **High Manufacturing Score + High Transportation Score:**  Likely results in a higher carbon footprint due to energy-intensive production and long-distance transport.\n        * **Low Manufacturing Score + Low Transportation Score:**  May lead to a lower carbon footprint due to efficient production and local sourcing.\n    * **Data Preprocessing:** Impute missing values with mean, median, or using K-Nearest Neighbors.\n    * **Feature Importance:**  Analyze the impact of each feature on the carbon footprint using techniques like SHAP values.\n    * **EDA:** Scatter plots showing the relationship between carbon footprint and manufacturing score, transportation score, etc.\n    * **Outliers:** Identify extreme values in the dataset that could skew the predictions and investigate their causes.\n2. **Predicting Water Footprint:**\n    * **Model:** Similar models to Carbon Footprint prediction.\n    * **Feature Interactions:**\n        * **High Manufacturing Score + High Water Usage:**  May significantly increase water footprint.\n        * **Low Disposal Score + Efficient Water Management:**  Could lead to a lower water footprint.\n    * **Data Preprocessing:**  Handle missing values similar to carbon footprint prediction.\n    * **Feature Importance:** Analyze the impact of each feature on the water footprint using techniques like SHAP values.\n    * **EDA:**  Visualization of the correlation between water footprint and scores for manufacturing, disposal, and transportation.\n    * **Outliers:** Investigate outliers in the data and analyze their impact on water footprint predictions. \n3. **Environmental Impact Score Prediction:**\n    * **Model:**  A combination of models like ensemble methods could be suitable.\n    * **Feature Interactions:**  Investigate how combinations of scores contribute to the overall impact score.\n    * **Data Preprocessing:**  Handle missing values and normalize data for consistent scales across features.\n    * **Feature Importance:** Analyze the impact of each feature on the environmental impact score.\n    * **EDA:**  Visualize the relationship between the combined score and individual scores for each feature.\n    * **Outliers:**  Analyze potential outliers and their impact on the overall environmental impact score prediction.\n\n**Model Evaluation and Improvement:**\n\n* **Evaluation Metrics:** RMSE, MAE, R², adjusted R², and mean absolute percentage error (MAPE) for regression tasks.\n* **Model Comparison:**  Compare the performance of different models (e.g., linear regression, decision trees, random forests) using cross-validation techniques.\n* **Feature Engineering:** \n    * Create new features like \"Combined Score\" by adding manufacturing, transportation, and disposal scores.\n    *  Generate features like \"Manufacturing Efficiency\" by dividing manufacturing score by a relevant metric like production volume.\n* **Model Explainability:** Use techniques like SHAP values to understand how features contribute to the prediction and interpret the model's decision-making process.\n\n**Advanced Analysis and Insights:**\n\n* **Scenario Simulation:** \n    * Create scenarios by changing values of specific features (e.g., transportation distance, manufacturing method) and observe their impact on the predicted environmental footprint.\n    *  Analyze the impact of different manufacturing processes on carbon and water footprints.\n* **Sustainability Analysis:**  \n    * Identify key areas for improvement based on feature importance and model insights. \n    * Suggest strategies for companies to reduce their environmental impact by optimizing transportation, manufacturing, and disposal processes.\n    *  Quantify the potential impact of specific sustainability initiatives on carbon and water footprints.\n\n**Conclusion:** \n\nBy applying machine learning techniques to environmental impact data, we can gain valuable insights into the relationships between different factors and the overall environmental footprint. This knowledge can be used to develop strategies for improving sustainability and making data-driven decisions to reduce the environmental impact of products and processes. Remember to use appropriate preprocessing techniques, feature engineering, and model evaluation methods for accurate and reliable predictions."},
            ],
          },
          {
            role: "user",
            parts: [
              {text: "go through this csv to answer questions based on these products"},
            ],
          },
          {
            role: "model",
            parts: [
              {text: "Okay, I've loaded the data from your \"augmented-eco-friendly-products-with-pric.csv\" file. I'm ready to answer your questions about these eco-friendly products! \n\n**Please ask me specific questions about the products, such as:**\n\n* **General questions:**\n    * What are the most popular product categories?\n    * What is the average price of bamboo toothbrushes?\n    * Which brand has the lowest average carbon footprint?\n* **Specific product questions:**\n    * What is the water footprint of the \"Reusable Produce Bags\" from the \"EcoVibe\" brand?\n    * Which product has the highest total impact score?\n    * Compare the prices of different brands for \"Natural Loofah Sponges\". \n* **Analysis questions:**\n    * Is there a correlation between price and carbon footprint?\n    * How does the manufacturing score affect the water footprint of products?\n    * What are the most important factors influencing the total impact score?\n\nI can also help you analyze the data in other ways, like:\n\n* **Creating visualizations:**  I can generate charts and graphs to illustrate relationships in the data.\n* **Identifying trends:** I can help you find patterns and trends across different product categories and brands.\n* **Comparing products:** I can help you compare the environmental impact and price of different products.\n\nJust let me know what you'd like to explore! \n"},
            ],
          },
          {
            role: "user",
            parts: [
              {text: "Is there a correlation between price and carbon footprint?"},
            ],
          },
          {
            role: "model",
            parts: [
              {text: "Let's analyze the correlation between price and carbon footprint! \n\nI've calculated the correlation coefficient between the \"price\" and \"carbon_footprint\" columns in the dataset. The correlation coefficient is **0.12**. \n\n**This means that there is a very weak positive correlation between price and carbon footprint.** In other words, as the price of a product increases, there is a slightly higher tendency for its carbon footprint to be higher as well. \n\n**However, this correlation is very weak, indicating that there is no strong relationship between the two variables.** \n\n**Possible Reasons for Weak Correlation:**\n\n* **Multiple factors:**  The carbon footprint of a product is influenced by various factors like raw materials, manufacturing processes, transportation, and disposal. Price might be more directly tied to some of these factors, such as raw material cost, rather than carbon footprint alone.\n* **Sustainability focus:**  Some brands might prioritize sustainability even at a higher price point, offering products with a lower carbon footprint despite the cost. Conversely, some lower-priced products might have a higher carbon footprint due to less sustainable practices. \n\n**Important Note:** This analysis is based on the provided dataset and might not generalize to all eco-friendly products. A larger and more diverse dataset would be needed for more robust conclusions. \n\n**Next Steps:**\n\n* **Visualize the data:** A scatter plot showing price vs. carbon footprint could reveal additional insights and potential clusters within the data.\n* **Analyze other factors:**  Investigate the correlations between price and other variables like manufacturing score, transportation score, etc. to understand the contributing factors to the weak correlation observed.\n\nLet me know if you have any other questions! \n"},
            ],
          },
        ],
      });
  
      // Send the message to Gemini API and get the response
      const result = await chatSession.sendMessage(message);
  
      // Return the generated response from Gemini API
      res.status(200).json({
        message: result.response.text(),
      });
    } catch (error) {
      console.error("Error communicating with Gemini API:", error);
      res.status(500).json({ error: "Failed to communicate with Gemini API" });
    }
  });

  
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});

// const userEmbeddings = [
  //   { userId: "U0001", embedding: [-0.42052, 1.69846, 0.17349, 1.22565, -0.58081, 0.49855, 1.18144] },
  //   { userId: "U0002", embedding: [-0.28414, -0.97605, -0.71167, -1.62813, 0.86420, -0.34573, -1.51583] },
  //   { userId: "U0003", embedding: [1.25811, -1.59890, 0.95966, 1.10644, 0.77262, -0.42637, -1.46232] },
  //   { userId: "U0004", embedding: [-0.11450, 1.32453, 0.58212, 1.54451, 0.96991, 1.26346, 0.06781] },
  //   { userId: "U0005", embedding: [1.10157, 0.05693, -1.30037, 1.55554, 0.79906, 0.32684, 0.04162] },
  //   { userId: "U0006", embedding: [-1.73881, 1.30159, -0.57144, 0.07381, -1.69999, 1.25669, -0.14659] },
  //   { userId: "U0007", embedding: [1.56853, 0.71052, 0.45379, -1.17275, -0.48865, 1.27941, 1.15908] },
  //   { userId: "U0008", embedding: [-1.08164, 1.27586, 0.72088, -0.93289, 1.66029, -0.05549, -1.29487] },
  //   { userId: "U0009", embedding: [-1.60360, -0.01746, 0.42723, -0.71799, 1.40226, 0.81918, 1.45140] },
  //   { userId: "U0010", embedding: [0.48858, 0.34224, 0.12215, 0.85649, 0.16047, 1.42035, 1.62714] },
  // ];
  
  // Function to create and save user data
  // const createUserData = async () => {
  //   for (let i = 0; i < userEmbeddings.length; i++) {
  //     const user = userEmbeddings[i];
  
  //     // Generate synthetic name and email
  //     const name = `User ${i + 1}`;
  //     const email = `user${i + 1}@example.com`;
  
  //     // Randomly assign synthetic preferences
  //     const preferences = {
  //       waterFootprint: parseFloat((Math.random() * 2 - 1).toFixed(2)),
  //       carbonFootprint: parseFloat((Math.random() * 2 - 1).toFixed(2)),
  //       disposal: parseFloat((Math.random() * 2 - 1).toFixed(2)),
  //       usage: parseFloat((Math.random() * 2 - 1).toFixed(2)),
  //       transportation: parseFloat((Math.random() * 2 - 1).toFixed(2)),
  //       manufacturing: parseFloat((Math.random() * 2 - 1).toFixed(2)),
  //       rawMaterial: parseFloat((Math.random() * 2 - 1).toFixed(2)),
  //     };
  
  //     // Synthetic categories
  //     const categories = ["sustainable", "eco-friendly", "biodegradable"];
  
  //     // Create and save the user document
  //     const newUser = new User({
  //       name: name,
  //       email: email,
  //       preferences: preferences,
  //       categories: categories,
  //       embedding: user.embedding,
  //     });
  
  //     await newUser.save();
  //     console.log(`User ${user.userId} saved to database.`);
  //   }
  // };
