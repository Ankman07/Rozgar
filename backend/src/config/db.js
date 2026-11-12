import mongoose from 'mongoose';

// The one place the database connection and its index behaviour are decided.
//
// autoIndex: Mongoose builds the indexes declared in the models when the app starts. That is convenient in
// development. On a large production collection, building indexes at startup can be slow and heavy, so
// production deployments usually turn it off and build indexes in a controlled step. MONGOOSE_AUTO_INDEX=false
// turns it off. The benchmark scripts do that so the collection can be measured with and without indexes.
export const autoIndexEnabled = () => process.env.MONGOOSE_AUTO_INDEX !== 'false';

export const connectDatabase = (uri) => mongoose.connect(uri, { autoIndex: autoIndexEnabled() });
